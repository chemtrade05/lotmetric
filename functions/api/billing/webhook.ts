import { verifyHmacSha256 } from '../../_lib/crypto';
import type { PagesContext } from '../../_lib/env';
import { jsonResponse } from '../../_lib/session';

const PADDLE_MAX_TIMESTAMP_DRIFT_SEC = 300; // 5 minutes replay-protection tolerance

interface PaddleWebhookBody {
  event_id?: string;
  event_type?: string;
  occurred_at?: string;
  data?: {
    id?: string;
    status?: string;
    customer_id?: string;
    subscription_id?: string | null;
    custom_data?: {
      user_id?: string;
      user_email?: string;
    } | null;
    current_billing_period?: {
      starts_at?: string | null;
      ends_at?: string | null;
    } | null;
    next_billed_at?: string | null;
    canceled_at?: string | null;
    billing_period?: {
      starts_at?: string | null;
      ends_at?: string | null;
    } | null;
  };
}

interface LemonSqueezyWebhookBody {
  meta?: {
    event_name?: string;
    webhook_id?: string;
    custom_data?: { user_id?: string };
  };
  data?: {
    id?: string;
    attributes?: {
      status?: string;
      customer_id?: number | string;
      user_email?: string;
      renews_at?: string | null;
      ends_at?: string | null;
    };
  };
}

/**
 * Parses and verifies Paddle Billing `Paddle-Signature` header (`ts=<unix>;h1=<hex>`).
 * Computes HMAC-SHA256 over `${ts}:${rawBody}` in constant time and enforces replay tolerance.
 */
async function verifyPaddleSignature(
  rawBody: string,
  headerValue: string,
  secret: string,
  nowMs = Date.now(),
): Promise<boolean> {
  const parts = headerValue.split(';');
  let tsStr = '';
  const hashes: string[] = [];

  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key === 'ts') tsStr = val;
    else if (key === 'h1' && val) hashes.push(val);
  }

  if (!tsStr || hashes.length === 0 || !/^\d+$/.test(tsStr)) {
    return false;
  }

  const tsSec = Number(tsStr);
  const nowSec = Math.floor(nowMs / 1000);
  if (!Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > PADDLE_MAX_TIMESTAMP_DRIFT_SEC) {
    return false;
  }

  const signedPayload = `${tsStr}:${rawBody}`;
  for (const h1 of hashes) {
    if (await verifyHmacSha256(signedPayload, h1, secret)) {
      return true;
    }
  }
  return false;
}

async function applyPlanUpdate(
  db: PagesContext['env']['DB'],
  params: {
    provider: string;
    userId?: string | null;
    email?: string | null;
    customerId?: string | null;
    subscriptionId?: string | null;
    plan: 'free' | 'pro';
    status: string;
    endsAt: number | null;
    now: number;
  },
): Promise<void> {
  const { provider, userId, email, customerId, subscriptionId, plan, status, endsAt, now } = params;

  if (userId) {
    await db
      .prepare(
        `UPDATE users
         SET plan = ?, subscription_status = ?, subscription_ends_at = ?,
             billing_provider = ?, billing_customer_id = COALESCE(?, billing_customer_id),
             billing_subscription_id = COALESCE(?, billing_subscription_id), updated_at = ?
         WHERE id = ?`,
      )
      .bind(plan, status, endsAt, provider, customerId ?? null, subscriptionId ?? null, now, userId)
      .run();
    return;
  }

  if (subscriptionId) {
    const bySub = await db
      .prepare(
        `UPDATE users
         SET plan = ?, subscription_status = ?, subscription_ends_at = ?,
             billing_provider = ?, billing_customer_id = COALESCE(?, billing_customer_id),
             updated_at = ?
         WHERE billing_subscription_id = ?`,
      )
      .bind(plan, status, endsAt, provider, customerId ?? null, now, subscriptionId)
      .run();
    if ((bySub.meta?.changes ?? 0) > 0) return;
  }

  if (customerId) {
    const byCust = await db
      .prepare(
        `UPDATE users
         SET plan = ?, subscription_status = ?, subscription_ends_at = ?,
             billing_provider = ?, billing_subscription_id = COALESCE(?, billing_subscription_id),
             updated_at = ?
         WHERE billing_customer_id = ?`,
      )
      .bind(plan, status, endsAt, provider, subscriptionId ?? null, now, customerId)
      .run();
    if ((byCust.meta?.changes ?? 0) > 0) return;
  }

  if (email) {
    await db
      .prepare(
        `UPDATE users
         SET plan = ?, subscription_status = ?, subscription_ends_at = ?,
             billing_provider = ?, billing_customer_id = COALESCE(?, billing_customer_id),
             billing_subscription_id = COALESCE(?, billing_subscription_id), updated_at = ?
         WHERE email = ?`,
      )
      .bind(
        plan,
        status,
        endsAt,
        provider,
        customerId ?? null,
        subscriptionId ?? null,
        now,
        email.trim().toLowerCase(),
      )
      .run();
  }
}

/**
 * Cryptographically signed billing webhook endpoint (Paddle Billing v1 `Paddle-Signature` primary).
 * Strictly updates `users.plan` server-side — never callable from untrusted browsers.
 */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const secret = env.PADDLE_WEBHOOK_SECRET || env.BILLING_WEBHOOK_SECRET;

  if (!env.DB || !secret) {
    return jsonResponse({ error: 'Webhook not configured', code: 'NOT_CONFIGURED' }, 503);
  }

  const paddleSig = request.headers.get('paddle-signature') ?? '';
  const legacySig = request.headers.get('x-signature') ?? '';

  if (!paddleSig && !legacySig) {
    return jsonResponse({ error: 'Missing signature', code: 'UNAUTHORIZED' }, 401);
  }

  const rawBody = await request.text();
  if (rawBody.length > 65_536) {
    return jsonResponse({ error: 'Payload too large', code: 'PAYLOAD_TOO_LARGE' }, 413);
  }

  const now = Date.now();

  if (paddleSig) {
    const valid = await verifyPaddleSignature(rawBody, paddleSig, secret, now);
    if (!valid) {
      return jsonResponse({ error: 'Invalid Paddle signature', code: 'UNAUTHORIZED' }, 401);
    }

    let payload: PaddleWebhookBody;
    try {
      payload = JSON.parse(rawBody) as PaddleWebhookBody;
    } catch {
      return jsonResponse({ error: 'Invalid JSON', code: 'INVALID_BODY' }, 400);
    }

    const eventType = payload.event_type ?? '';
    const data = payload.data ?? {};
    const eventId =
      payload.event_id || `paddle:${eventType}:${data.id ?? ''}:${payload.occurred_at ?? ''}`;

    try {
      const already = await env.DB.prepare('SELECT event_id FROM webhook_events WHERE event_id = ?')
        .bind(eventId)
        .first<{ event_id: string }>();
      if (already) {
        return jsonResponse({ ok: true, duplicate: true });
      }

      const status = String(data.status ?? '').toLowerCase();
      const userId = data.custom_data?.user_id ?? null;
      const email = data.custom_data?.user_email ?? null;
      const customerId = data.customer_id ?? null;

      const isTransactionEvent = eventType.startsWith('transaction.');
      const isSubscriptionEvent = eventType.startsWith('subscription.');

      if (isSubscriptionEvent || (isTransactionEvent && (status === 'completed' || status === 'paid'))) {
        const subscriptionId = isSubscriptionEvent
          ? (data.id ?? null)
          : (data.subscription_id ?? null);

        const endIso =
          data.current_billing_period?.ends_at ??
          data.billing_period?.ends_at ??
          data.next_billed_at ??
          null;
        const parsedEndsAt = endIso ? Date.parse(endIso) : NaN;
        const endsAt = Number.isFinite(parsedEndsAt) ? parsedEndsAt : null;

        let nextPlan: 'free' | 'pro' = 'free';
        let normalizedStatus = status || 'inactive';

        if (isTransactionEvent) {
          nextPlan = 'pro';
          normalizedStatus = 'active';
        } else {
          const activeStatuses = new Set(['active', 'trialing']);
          const graceStatuses = new Set(['canceled', 'cancelled', 'past_due', 'paused']);
          if (activeStatuses.has(status)) {
            nextPlan = 'pro';
          } else if (graceStatuses.has(status) && endsAt !== null && endsAt > now) {
            nextPlan = 'pro';
          }
        }

        await applyPlanUpdate(env.DB, {
          provider: 'paddle',
          userId,
          email,
          customerId,
          subscriptionId,
          plan: nextPlan,
          status: normalizedStatus,
          endsAt,
          now,
        });
      }

      await env.DB.prepare(
        'INSERT INTO webhook_events (event_id, provider, event_name, processed_at) VALUES (?, ?, ?, ?)',
      )
        .bind(eventId, 'paddle', eventType, now)
        .run();

      return jsonResponse({ ok: true });
    } catch (err) {
      console.error(JSON.stringify({ event: 'paddle_webhook_error', error: String(err) }));
      return jsonResponse({ error: 'Webhook processing failed', code: 'SERVER_ERROR' }, 500);
    }
  }

  // Legacy X-Signature fallback (explicitly gated by BILLING_PROVIDER=lemonsqueezy)
  if (env.BILLING_PROVIDER !== 'lemonsqueezy') {
    return jsonResponse({ error: 'Unsupported signature header', code: 'UNAUTHORIZED' }, 401);
  }

  const validLegacy = await verifyHmacSha256(rawBody, legacySig, secret);
  if (!validLegacy) {
    return jsonResponse({ error: 'Invalid signature', code: 'UNAUTHORIZED' }, 401);
  }

  let legacyPayload: LemonSqueezyWebhookBody;
  try {
    legacyPayload = JSON.parse(rawBody) as LemonSqueezyWebhookBody;
  } catch {
    return jsonResponse({ error: 'Invalid JSON', code: 'INVALID_BODY' }, 400);
  }

  const eventName = legacyPayload.meta?.event_name ?? '';
  const dataId = String(legacyPayload.data?.id ?? '');
  const eventId =
    legacyPayload.meta?.webhook_id ||
    `${eventName}:${dataId}:${legacyPayload.data?.attributes?.status ?? ''}`;

  try {
    const already = await env.DB.prepare('SELECT event_id FROM webhook_events WHERE event_id = ?')
      .bind(eventId)
      .first<{ event_id: string }>();
    if (already) {
      return jsonResponse({ ok: true, duplicate: true });
    }

    const attrs = legacyPayload.data?.attributes ?? {};
    const status = String(attrs.status ?? '').toLowerCase();
    const endIso = attrs.ends_at ?? attrs.renews_at ?? null;
    const parsedEndsAt = endIso ? Date.parse(endIso) : NaN;
    const endsAt = Number.isFinite(parsedEndsAt) ? parsedEndsAt : null;

    const activeStatuses = new Set(['active', 'on_trial', 'paused']);
    const graceStatuses = new Set(['cancelled', 'past_due']);
    let nextPlan: 'free' | 'pro' = 'free';
    if (activeStatuses.has(status)) {
      nextPlan = 'pro';
    } else if (graceStatuses.has(status) && endsAt !== null && endsAt > now) {
      nextPlan = 'pro';
    }

    await applyPlanUpdate(env.DB, {
      provider: 'lemonsqueezy',
      userId: legacyPayload.meta?.custom_data?.user_id ?? null,
      email: attrs.user_email ?? null,
      customerId: attrs.customer_id !== undefined ? String(attrs.customer_id) : null,
      subscriptionId: dataId || null,
      plan: nextPlan,
      status: status || 'inactive',
      endsAt,
      now,
    });

    await env.DB.prepare(
      'INSERT INTO webhook_events (event_id, provider, event_name, processed_at) VALUES (?, ?, ?, ?)',
    )
      .bind(eventId, 'lemonsqueezy', eventName, now)
      .run();

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error(JSON.stringify({ event: 'billing_webhook_error', error: String(err) }));
    return jsonResponse({ error: 'Webhook processing failed', code: 'SERVER_ERROR' }, 500);
  }
}
