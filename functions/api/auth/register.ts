import { generateOpaqueToken, hashPassword, sha256Hex } from '../../_lib/crypto';
import { sendVerificationEmail } from '../../_lib/email';
import type { PagesContext, UserRow } from '../../_lib/env';
import {
  assertSameOrigin,
  checkRateLimit,
  createSession,
  getClientIp,
  isValidEmail,
  jsonResponse,
  readBoundedJson,
  sanitizeNickname,
  serializeUser,
} from '../../_lib/session';

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  if (!env.DB) {
    return jsonResponse({ error: 'Database unavailable', code: 'DB_UNAVAILABLE' }, 503);
  }

  const ip = getClientIp(request);
  const allowed = await checkRateLimit(env.DB, `reg:${ip}`, 8, 15 * 60 * 1000);
  if (!allowed) {
    return jsonResponse({ error: 'Too many registration attempts', code: 'RATE_LIMITED' }, 429);
  }

  const parsed = await readBoundedJson<{
    email?: unknown;
    nickname?: unknown;
    password?: unknown;
    locale?: unknown;
  }>(request);
  if (!parsed.ok) return parsed.response;

  const email = typeof parsed.data.email === 'string' ? parsed.data.email.trim().toLowerCase() : '';
  const nickname =
    typeof parsed.data.nickname === 'string' ? sanitizeNickname(parsed.data.nickname) : '';
  const password = typeof parsed.data.password === 'string' ? parsed.data.password : '';
  const locale = parsed.data.locale === 'ru' ? 'ru' : 'en';

  if (!isValidEmail(email)) {
    return jsonResponse({ error: 'Invalid email address', code: 'INVALID_EMAIL' }, 400);
  }
  if (nickname.length < 2) {
    return jsonResponse(
      { error: 'Nickname must be at least 2 characters', code: 'INVALID_NICKNAME' },
      400,
    );
  }
  if (password.length < 8 || password.length > 128) {
    return jsonResponse(
      { error: 'Password must be between 8 and 128 characters', code: 'INVALID_PASSWORD' },
      400,
    );
  }

  try {
    const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>();
    if (existing) {
      return jsonResponse({ error: 'Account with this email already exists', code: 'EMAIL_TAKEN' }, 409);
    }

    const { hashHex, saltHex } = await hashPassword(password);
    const userId = crypto.randomUUID();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO users (
        id, email, nickname, password_hash, password_salt, email_verified,
        plan, subscription_status, subscription_ends_at,
        quick_copy_enabled, quick_copy_lot_step, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 0, 'free', 'inactive', NULL, 0, '0.01', ?, ?)`,
    )
      .bind(userId, email, nickname, hashHex, saltHex, now, now)
      .run();

    // Generate single-use email verification token
    const rawVerifyToken = generateOpaqueToken(32);
    const verifyTokenHash = await sha256Hex(rawVerifyToken);
    await env.DB.prepare(
      `INSERT INTO email_tokens (id, user_id, purpose, token_hash, expires_at, created_at)
       VALUES (?, ?, 'verify_email', ?, ?, ?)`,
    )
      .bind(crypto.randomUUID(), userId, verifyTokenHash, now + VERIFY_TOKEN_TTL_MS, now)
      .run();

    const origin = env.APP_ORIGIN || new URL(request.url).origin;
    const verifyUrl = `${origin}/?verify_token=${encodeURIComponent(rawVerifyToken)}`;

    const emailPromise = sendVerificationEmail(env, email, nickname, verifyUrl, locale);
    if (context.waitUntil) {
      context.waitUntil(emailPromise);
    } else {
      await emailPromise;
    }

    const { cookie } = await createSession(env.DB, userId, request.url);
    const userRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
      .bind(userId)
      .first<UserRow>();

    return jsonResponse(
      {
        user: userRow ? serializeUser(userRow) : null,
        profiles: [],
        verificationEmailSent: Boolean(env.RESEND_API_KEY),
      },
      201,
      { 'Set-Cookie': cookie },
    );
  } catch (err) {
    console.error(JSON.stringify({ event: 'auth_register_error', error: String(err) }));
    return jsonResponse({ error: 'Registration failed', code: 'SERVER_ERROR' }, 500);
  }
}
