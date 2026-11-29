import type { PagesContext } from '../../_lib/env';
import {
  assertSameOrigin,
  clearSessionCookie,
  jsonResponse,
  revokeCurrentSession,
} from '../../_lib/session';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  try {
    if (env.DB) {
      await revokeCurrentSession(env.DB, request);
    }
  } catch {
    // always clear cookie client-side even if DB cleanup had an error
  }

  return jsonResponse({ ok: true }, 200, {
    'Set-Cookie': clearSessionCookie(request.url),
  });
}
