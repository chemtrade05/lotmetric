import type { PagesContext } from '../../_lib/env';
import { listUserProfiles } from '../../_lib/profiles';
import { getAuthenticatedUser, isUserPro, jsonResponse, serializeUser } from '../../_lib/session';

function resolvePaddleEnvironment(env: PagesContext['env']): 'sandbox' | 'production' {
  if (env.PADDLE_ENVIRONMENT === 'sandbox') return 'sandbox';
  if (env.PADDLE_API_KEY?.startsWith('pdl_sdbx_')) return 'sandbox';
  if (env.PADDLE_CLIENT_TOKEN?.startsWith('test_')) return 'sandbox';
  return 'production';
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const paddleConfigured = Boolean(
    env.PADDLE_API_KEY && (env.PADDLE_PRICE_MONTHLY_ID || env.PADDLE_PRICE_ANNUAL_ID),
  );
  const billingConfigured =
    paddleConfigured ||
    Boolean(env.BILLING_CHECKOUT_MONTHLY_URL || env.BILLING_CHECKOUT_ANNUAL_URL);
  const paddleClientToken = env.PADDLE_CLIENT_TOKEN || null;
  const paddleEnvironment = resolvePaddleEnvironment(env);

  if (!env.DB) {
    return jsonResponse({
      user: null,
      profiles: [],
      billingConfigured,
      paddleClientToken,
      paddleEnvironment,
    });
  }

  try {
    const userRow = await getAuthenticatedUser(request, env.DB);

    if (!userRow) {
      return jsonResponse({
        user: null,
        profiles: [],
        billingConfigured,
        paddleClientToken,
        paddleEnvironment,
      });
    }

    const profiles = isUserPro(userRow) ? await listUserProfiles(env.DB, userRow.id) : [];

    return jsonResponse({
      user: serializeUser(userRow),
      profiles,
      billingConfigured,
      paddleClientToken,
      paddleEnvironment,
    });
  } catch (err) {
    console.error(JSON.stringify({ event: 'auth_me_error', error: String(err) }));
    return jsonResponse({
      user: null,
      profiles: [],
      billingConfigured: false,
      paddleClientToken: null,
      paddleEnvironment: 'production',
    });
  }
}
