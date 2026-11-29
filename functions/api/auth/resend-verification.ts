import { generateOpaqueToken, sha256Hex } from '../../_lib/crypto';
import { sendVerificationEmail } from '../../_lib/email';
import type { PagesContext } from '../../_lib/env';
import {
  assertSameOrigin,
  checkRateLimit,
  jsonResponse,
  readBoundedJson,
  requireUser,
} from '../../_lib/session';

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  if (auth.user.email_verified === 1) {
    return jsonResponse({ ok: true, alreadyVerified: true });
  }

  const allowed = await checkRateLimit(env.DB, `verify:${auth.user.id}`, 3, 15 * 60 * 1000);
  if (!allowed) {
    return jsonResponse({ error: 'Please wait before requesting another email', code: 'RATE_LIMITED' }, 429);
  }

  const parsed = await readBoundedJson<{ locale?: unknown }>(request);
  const locale = parsed.ok && parsed.data.locale === 'ru' ? 'ru' : 'en';

  const now = Date.now();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = await sha256Hex(rawToken);

  await env.DB.prepare(
    `INSERT INTO email_tokens (id, user_id, purpose, token_hash, expires_at, created_at)
     VALUES (?, ?, 'verify_email', ?, ?, ?)`,
  )
    .bind(crypto.randomUUID(), auth.user.id, tokenHash, now + VERIFY_TOKEN_TTL_MS, now)
    .run();

  const origin = env.APP_ORIGIN || new URL(request.url).origin;
  const verifyUrl = `${origin}/?verify_token=${encodeURIComponent(rawToken)}`;
  const sent = await sendVerificationEmail(env, auth.user.email, auth.user.nickname, verifyUrl, locale);

  return jsonResponse({ ok: true, verificationEmailSent: sent });
}
