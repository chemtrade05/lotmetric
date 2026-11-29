import type { PagesContext } from '../../_lib/env';
import {
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  requireUser,
} from '../../_lib/session';

function resolvePaddleBaseUrl(env: PagesContext['env']): {
  apiBase: string;
  environment: 'sandbox' | 'production';
} {
  const isSandbox =
    env.PADDLE_ENVIRONMENT === 'sandbox' ||
    Boolean(env.PADDLE_API_KEY?.startsWith('pdl_sdbx_')) ||
    Boolean(env.PADDLE_CLIENT_TOKEN?.startsWith('test_'));
  return {
    apiBase: isSandbox ? 'https://sandbox-api.paddle.com' : 'https://api.paddle.com',
    environment: isSandbox ? 'sandbox' : 'production',
  };
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  const auth = await requireUser(request, env);
  if (!auth.ok) return auth.response;

  const parsed = await readBoundedJson<{ interval?: unknown }>(request);
  if (!parsed.ok) return parsed.response;

  const interval = parsed.data.interval === 'annual' ? 'annual' : 'monthly';

  // Primary path: Paddle Billing API v1 (creates server-authenticated transaction with user_id custom_data)
  const paddlePriceId =
    interval === 'annual' ? env.PADDLE_PRICE_ANNUAL_ID : env.PADDLE_PRICE_MONTHLY_ID;

  if (env.PADDLE_API_KEY && paddlePriceId) {
    const { apiBase, environment } = resolvePaddleBaseUrl(env);
    try {
      const txnBody: Record<string, unknown> = {
        items: [{ price_id: paddlePriceId, quantity: 1 }],
        collection_mode: 'automatic',
        custom_data: {
          user_id: auth.user.id,
          user_email: auth.user.email,
        },
      };
      if (auth.user.billing_customer_id?.startsWith('ctm_')) {
        txnBody.customer_id = auth.user.billing_customer_id;
      }

      const paddleRes = await fetch(`${apiBase}/transactions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.PADDLE_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(txnBody),
      });

      if (!paddleRes.ok) {
        const errText = await paddleRes.text().catch(() => '');
        console.error(
          JSON.stringify({
            event: 'paddle_transaction_error',
            status: paddleRes.status,
            detail: errText.slice(0, 400),
          }),
        );
        return jsonResponse(
          { error: 'Unable to initialize Paddle checkout', code: 'CHECKOUT_FAILED' },
          502,
        );
      }

      const payload = (await paddleRes.json()) as {
        data?: { id?: string; checkout?: { url?: string | null } };
      };
      const transactionId = payload.data?.id ?? null;
      const checkoutUrl = payload.data?.checkout?.url ?? null;

      if (!transactionId) {
        return jsonResponse(
          { error: 'Invalid Paddle transaction response', code: 'CHECKOUT_FAILED' },
          502,
        );
      }

      return jsonResponse({
        provider: 'paddle',
        transactionId,
        url: checkoutUrl,
        clientToken: env.PADDLE_CLIENT_TOKEN || null,
        environment,
      });
    } catch (err) {
      console.error(JSON.stringify({ event: 'paddle_checkout_exception', error: String(err) }));
      return jsonResponse({ error: 'Checkout unavailable', code: 'SERVER_ERROR' }, 500);
    }
  }

  // Fallback path: static hosted checkout link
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
    checkoutUrl.searchParams.set('checkout[email]', auth.user.email);
    checkoutUrl.searchParams.set('checkout[custom][user_id]', auth.user.id);
    return jsonResponse({ provider: 'link', url: checkoutUrl.toString() });
  } catch {
    return jsonResponse({ error: 'Invalid checkout configuration', code: 'SERVER_ERROR' }, 500);
  }
}
