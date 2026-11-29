import type { PagesContext, UserRow } from '../_lib/env';
import {
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  requireProUser,
  serializeUser,
} from '../_lib/session';

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  const auth = await requireProUser(request, env);
  if (!auth.ok) return auth.response;

  const parsed = await readBoundedJson<{
    quickCopyEnabled?: unknown;
    quickCopyLotStep?: unknown;
  }>(request);
  if (!parsed.ok) return parsed.response;

  const nextEnabled =
    typeof parsed.data.quickCopyEnabled === 'boolean'
      ? parsed.data.quickCopyEnabled
        ? 1
        : 0
      : auth.user.quick_copy_enabled;

  const nextLotStep =
    parsed.data.quickCopyLotStep === 'exact' || parsed.data.quickCopyLotStep === '0.01'
      ? parsed.data.quickCopyLotStep
      : auth.user.quick_copy_lot_step;

  const now = Date.now();
  await env.DB.prepare(
    `UPDATE users
     SET quick_copy_enabled = ?, quick_copy_lot_step = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(nextEnabled, nextLotStep, now, auth.user.id)
    .run();

  const updated = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
    .bind(auth.user.id)
    .first<UserRow>();

  return jsonResponse({ user: updated ? serializeUser(updated) : serializeUser(auth.user) });
}
