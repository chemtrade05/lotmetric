import { sha256Hex } from '../../_lib/crypto';
import type { PagesContext, UserRow } from '../../_lib/env';
import { assertSameOrigin, jsonResponse, readBoundedJson, serializeUser } from '../../_lib/session';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;
  if (!env.DB) {
    return jsonResponse({ error: 'Database unavailable', code: 'DB_UNAVAILABLE' }, 503);
  }

  const parsed = await readBoundedJson<{ token?: unknown }>(request);
  if (!parsed.ok) return parsed.response;

  const rawToken = typeof parsed.data.token === 'string' ? parsed.data.token.trim() : '';
  if (rawToken.length < 32) {
    return jsonResponse({ error: 'Invalid verification token', code: 'INVALID_TOKEN' }, 400);
  }

  try {
    const tokenHash = await sha256Hex(rawToken);
    const now = Date.now();
    const record = await env.DB.prepare(
      `SELECT id, user_id FROM email_tokens
       WHERE token_hash = ? AND purpose = 'verify_email' AND expires_at > ?
       LIMIT 1`,
    )
      .bind(tokenHash, now)
      .first<{ id: string; user_id: string }>();

    if (!record) {
      return jsonResponse(
        { error: 'Verification link expired or already used', code: 'INVALID_TOKEN' },
        400,
      );
    }

    await env.DB.prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?')
      .bind(now, record.user_id)
      .run();
    await env.DB.prepare('DELETE FROM email_tokens WHERE id = ?').bind(record.id).run();

    const userRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
      .bind(record.user_id)
      .first<UserRow>();

    return jsonResponse({ ok: true, user: userRow ? serializeUser(userRow) : null });
  } catch (err) {
    console.error(JSON.stringify({ event: 'verify_email_error', error: String(err) }));
    return jsonResponse({ error: 'Verification failed', code: 'SERVER_ERROR' }, 500);
  }
}
