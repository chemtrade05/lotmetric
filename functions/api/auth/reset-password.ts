import { hashPassword, sha256Hex } from '../../_lib/crypto';
import type { PagesContext } from '../../_lib/env';
import { assertSameOrigin, jsonResponse, readBoundedJson } from '../../_lib/session';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;
  if (!env.DB) {
    return jsonResponse({ error: 'Database unavailable', code: 'DB_UNAVAILABLE' }, 503);
  }

  const parsed = await readBoundedJson<{ token?: unknown; password?: unknown }>(request);
  if (!parsed.ok) return parsed.response;

  const rawToken = typeof parsed.data.token === 'string' ? parsed.data.token.trim() : '';
  const password = typeof parsed.data.password === 'string' ? parsed.data.password : '';

  if (rawToken.length < 32) {
    return jsonResponse({ error: 'Invalid reset token', code: 'INVALID_TOKEN' }, 400);
  }
  if (password.length < 8 || password.length > 128) {
    return jsonResponse(
      { error: 'Password must be between 8 and 128 characters', code: 'INVALID_PASSWORD' },
      400,
    );
  }

  try {
    const tokenHash = await sha256Hex(rawToken);
    const now = Date.now();
    const record = await env.DB.prepare(
      `SELECT id, user_id FROM email_tokens
       WHERE token_hash = ? AND purpose = 'reset_password' AND expires_at > ?
       LIMIT 1`,
    )
      .bind(tokenHash, now)
      .first<{ id: string; user_id: string }>();

    if (!record) {
      return jsonResponse({ error: 'Reset link expired or invalid', code: 'INVALID_TOKEN' }, 400);
    }

    const { hashHex, saltHex } = await hashPassword(password);
    await env.DB.prepare(
      'UPDATE users SET password_hash = ?, password_salt = ?, email_verified = 1, updated_at = ? WHERE id = ?',
    )
      .bind(hashHex, saltHex, now, record.user_id)
      .run();

    // Consume reset token and revoke all existing sessions for security
    await env.DB.prepare('DELETE FROM email_tokens WHERE id = ?').bind(record.id).run();
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(record.user_id).run();

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error(JSON.stringify({ event: 'reset_password_error', error: String(err) }));
    return jsonResponse({ error: 'Password reset failed', code: 'SERVER_ERROR' }, 500);
  }
}
