import type { PagesContext } from '../../_lib/env';
import { listUserProfiles } from '../../_lib/profiles';
import { getAuthenticatedUser, isUserPro, jsonResponse, serializeUser } from '../../_lib/session';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse({ user: null, profiles: [], billingConfigured: false });
  }

  try {
    const userRow = await getAuthenticatedUser(request, env.DB);
    const billingConfigured = Boolean(
      env.BILLING_CHECKOUT_MONTHLY_URL || env.BILLING_CHECKOUT_ANNUAL_URL,
    );

    if (!userRow) {
      return jsonResponse({ user: null, profiles: [], billingConfigured });
    }

    const profiles = isUserPro(userRow) ? await listUserProfiles(env.DB, userRow.id) : [];

    return jsonResponse({
      user: serializeUser(userRow),
      profiles,
      billingConfigured,
    });
  } catch (err) {
    console.error(JSON.stringify({ event: 'auth_me_error', error: String(err) }));
    return jsonResponse({ user: null, profiles: [], billingConfigured: false });
  }
}
