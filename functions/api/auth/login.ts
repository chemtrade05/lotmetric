import { verifyPassword } from '../../_lib/crypto';
import type { PagesContext, UserRow } from '../../_lib/env';
import { listUserProfiles } from '../../_lib/profiles';
import {
  assertSameOrigin,
  checkRateLimit,
  createSession,
  getClientIp,
  isUserPro,
  isValidEmail,
  jsonResponse,
  readBoundedJson,
  serializeUser,
} from '../../_lib/session';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  if (!env.DB) {
    return jsonResponse({ error: 'Database unavailable', code: 'DB_UNAVAILABLE' }, 503);
  }

  const parsed = await readBoundedJson<{ email?: unknown; password?: unknown }>(request);
  if (!parsed.ok) return parsed.response;

  const email = typeof parsed.data.email === 'string' ? parsed.data.email.trim().toLowerCase() : '';
  const password = typeof parsed.data.password === 'string' ? parsed.data.password : '';

  const ip = getClientIp(request);
  const ipOk = await checkRateLimit(env.DB, `login:ip:${ip}`, 20, 15 * 60 * 1000);
  const emailOk = email
    ? await checkRateLimit(env.DB, `login:em:${email}`, 10, 15 * 60 * 1000)
    : true;
  if (!ipOk || !emailOk) {
    return jsonResponse({ error: 'Too many login attempts. Try later.', code: 'RATE_LIMITED' }, 429);
  }

  if (!isValidEmail(email) || password.length < 1 || password.length > 128) {
    return jsonResponse({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, 401);
  }

  try {
    const userRow = await env.DB.prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
      .bind(email)
      .first<UserRow>();

    if (!userRow) {
      return jsonResponse({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, 401);
    }

    const valid = await verifyPassword(password, userRow.password_hash, userRow.password_salt);
    if (!valid) {
      return jsonResponse({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, 401);
    }

    const { cookie } = await createSession(env.DB, userRow.id, request.url);
    const profiles = isUserPro(userRow) ? await listUserProfiles(env.DB, userRow.id) : [];

    return jsonResponse(
      {
        user: serializeUser(userRow),
        profiles,
      },
      200,
      { 'Set-Cookie': cookie },
    );
  } catch (err) {
    console.error(JSON.stringify({ event: 'auth_login_error', error: String(err) }));
    return jsonResponse({ error: 'Login failed', code: 'SERVER_ERROR' }, 500);
  }
}
