import { generateOpaqueToken, sha256Hex } from '../../_lib/crypto';
import { sendPasswordResetEmail } from '../../_lib/email';
import type { PagesContext } from '../../_lib/env';
import {
  assertSameOrigin,
  checkRateLimit,
  getClientIp,
  isValidEmail,
  jsonResponse,
  readBoundedJson,
} from '../../_lib/session';

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;
  if (!env.DB) {
    return jsonResponse({ error: 'Database unavailable', code: 'DB_UNAVAILABLE' }, 503);
  }

  const ip = getClientIp(request);
  const allowed = await checkRateLimit(env.DB, `reset:${ip}`, 5, 15 * 60 * 1000);
  if (!allowed) {
    return jsonResponse({ error: 'Too many requests', code: 'RATE_LIMITED' }, 429);
  }

  const parsed = await readBoundedJson<{ email?: unknown; locale?: unknown }>(request);
  if (!parsed.ok) return parsed.response;

  const email = typeof parsed.data.email === 'string' ? parsed.data.email.trim().toLowerCase() : '';
  const locale = parsed.data.locale === 'ru' ? 'ru' : 'en';

  // Always return generic ok=true to prevent account enumeration
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: true });
  }

  try {
    const user = await env.DB.prepare('SELECT id FROM users WHERE email = ? LIMIT 1')
      .bind(email)
      .first<{ id: string }>();

    if (user) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = await sha256Hex(rawToken);
      const now = Date.now();
      await env.DB.prepare(
        `INSERT INTO email_tokens (id, user_id, purpose, token_hash, expires_at, created_at)
         VALUES (?, ?, 'reset_password', ?, ?, ?)`,
      )
        .bind(crypto.randomUUID(), user.id, tokenHash, now + RESET_TOKEN_TTL_MS, now)
        .run();

      const origin = env.APP_ORIGIN || new URL(request.url).origin;
      const resetUrl = `${origin}/?reset_token=${encodeURIComponent(rawToken)}`;
      const emailPromise = sendPasswordResetEmail(env, email, resetUrl, locale);
      if (context.waitUntil) {
        context.waitUntil(emailPromise);
      } else {
        await emailPromise;
      }
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error(JSON.stringify({ event: 'forgot_password_error', error: String(err) }));
    return jsonResponse({ ok: true });
  }
}
