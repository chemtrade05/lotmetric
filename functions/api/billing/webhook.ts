import { verifyHmacSha256 } from '../../_lib/crypto';
import type { PagesContext } from '../../_lib/env';
import { jsonResponse } from '../../_lib/session';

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
 * Cryptographically signed billing webhook endpoint (Lemon Squeezy HMAC-SHA256).
 * Strictly updates `users.plan` server-side — never callable from untrusted browsers.
 */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!env.DB || !env.BILLING_WEBHOOK_SECRET) {
    return jsonResponse({ error: 'Webhook not configured', code: 'NOT_CONFIGURED' }, 503);
  }

  const signature = request.headers.get('x-signature') ?? '';
  if (!signature) {
    return jsonResponse({ error: 'Missing signature', code: 'UNAUTHORIZED' }, 401);
  }

  const rawBody = await request.text();
  if (rawBody.length > 65_536) {
    return jsonResponse({ error: 'Payload too large', code: 'PAYLOAD_TOO_LARGE' }, 413);
  }

  const validSig = await verifyHmacSha256(rawBody, signature, env.BILLING_WEBHOOK_SECRET);
  if (!validSig) {
    return jsonResponse({ error: 'Invalid signature', code: 'UNAUTHORIZED' }, 401);
  }

  let payload: LemonSqueezyWebhookBody;
  try {
    payload = JSON.parse(rawBody) as LemonSqueezyWebhookBody;
  } catch {
    return jsonResponse({ error: 'Invalid JSON', code: 'INVALID_BODY' }, 400);
  }

  const eventName = payload.meta?.event_name ?? '';
  const dataId = String(payload.data?.id ?? '');
  const eventId = payload.meta?.webhook_id || `${eventName}:${dataId}:${payload.data?.attributes?.status ?? ''}`;

  try {
    const already = await env.DB.prepare('SELECT event_id FROM webhook_events WHERE event_id = ?')
      .bind(eventId)
      .first<{ event_id: string }>();
    if (already) {
      return jsonResponse({ ok: true, duplicate: true });
    }

    const attrs = payload.data?.attributes ?? {};
    const userId = payload.meta?.custom_data?.user_id;
    const email = attrs.user_email?.trim().toLowerCase();
    const status = String(attrs.status ?? '').toLowerCase();

    const activeStatuses = new Set(['active', 'on_trial', 'paused']);
    const graceStatuses = new Set(['cancelled', 'past_due']);
    const now = Date.now();

    const endIso = attrs.ends_at ?? attrs.renews_at ?? null;
    const parsedEndsAt = endIso ? Date.parse(endIso) : NaN;
    const endsAt = Number.isFinite(parsedEndsAt) ? parsedEndsAt : null;

    let nextPlan: 'free' | 'pro' = 'free';
    if (activeStatuses.has(status)) {
      nextPlan = 'pro';
    } else if (graceStatuses.has(status) && endsAt !== null && endsAt > now) {
      nextPlan = 'pro';
    }

    const customerId = attrs.customer_id !== undefined ? String(attrs.customer_id) : null;
    const subscriptionId = dataId || null;

    if (userId) {
      await env.DB.prepare(
        `UPDATE users
         SET plan = ?, subscription_status = ?, subscription_ends_at = ?,
             billing_provider = 'lemonsqueezy', billing_customer_id = COALESCE(?, billing_customer_id),
             billing_subscription_id = COALESCE(?, billing_subscription_id), updated_at = ?
         WHERE id = ?`,
      )
        .bind(nextPlan, status || 'inactive', endsAt, customerId, subscriptionId, now, userId)
        .run();
    } else if (email) {
      await env.DB.prepare(
        `UPDATE users
         SET plan = ?, subscription_status = ?, subscription_ends_at = ?,
             billing_provider = 'lemonsqueezy', billing_customer_id = COALESCE(?, billing_customer_id),
             billing_subscription_id = COALESCE(?, billing_subscription_id), updated_at = ?
         WHERE email = ?`,
      )
        .bind(nextPlan, status || 'inactive', endsAt, customerId, subscriptionId, now, email)
        .run();
    }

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
