import type { PagesContext } from '../../_lib/env';
import {
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  requireUser,
} from '../../_lib/session';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  const parsed = await readBoundedJson<{ interval?: unknown }>(request);
  if (!parsed.ok) return parsed.response;

  const interval = parsed.data.interval === 'annual' ? 'annual' : 'monthly';
  const baseUrl =
    interval === 'annual'
      ? env.BILLING_CHECKOUT_ANNUAL_URL
      : env.BILLING_CHECKOUT_MONTHLY_URL;

  if (!baseUrl) {
    return jsonResponse(
      {
        error: 'Live billing checkout is not configured yet',
        code: 'BILLING_NOT_CONFIGURED',
      },
      503,
    );
  }

  try {
    const checkoutUrl = new URL(baseUrl);
    // Attach signed user_id & pre-filled email for Lemon Squeezy / Paddle checkout reconciliation
    checkoutUrl.searchParams.set('checkout[email]', auth.user.email);
    checkoutUrl.searchParams.set('checkout[custom][user_id]', auth.user.id);
    return jsonResponse({ url: checkoutUrl.toString() });
  } catch {
    return jsonResponse({ error: 'Invalid checkout configuration', code: 'SERVER_ERROR' }, 500);
  }
}
