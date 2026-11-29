import type { AccountProfileRow, PagesContext } from '../../_lib/env';
import {
  listUserProfiles,
  sanitizeOptionalPctString,
  sanitizePositiveNumericString,
} from '../../_lib/profiles';
import {
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  requireProUser,
} from '../../_lib/session';

const CURRENCY_CODE_RE = /^[A-Z0-9]{2,8}$/;

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env, params } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  const auth = await requireProUser(request, env);
  if (!auth.ok) return auth.response;

  const profileId = (params?.id ?? '').trim();
  if (!profileId || profileId.length > 64) {
    return jsonResponse({ error: 'Invalid profile id', code: 'INVALID_ID' }, 400);
  }

  const parsed = await readBoundedJson<{
    name?: unknown;
    brokerTag?: unknown;
    accountCurrency?: unknown;
    accountBalance?: unknown;
    riskMode?: unknown;
    riskValue?: unknown;
    dailyDrawdownPct?: unknown;
  }>(request);
  if (!parsed.ok) return parsed.response;

  try {
    const existing = await env.DB.prepare(
      'SELECT * FROM account_profiles WHERE id = ? AND user_id = ? LIMIT 1',
    )
      .bind(profileId, auth.user.id)
      .first<AccountProfileRow>();

    if (!existing) {
      return jsonResponse({ error: 'Profile not found', code: 'NOT_FOUND' }, 404);
    }

    const name =
      typeof parsed.data.name === 'string' && parsed.data.name.trim().length > 0
        ? parsed.data.name.trim().replace(/\s+/g, ' ').slice(0, 40)
        : existing.name;
    const brokerTag =
      typeof parsed.data.brokerTag === 'string'
        ? parsed.data.brokerTag.trim().slice(0, 32)
        : existing.broker_tag;
    const accountCurrency =
      typeof parsed.data.accountCurrency === 'string' &&
      CURRENCY_CODE_RE.test(parsed.data.accountCurrency.trim().toUpperCase())
        ? parsed.data.accountCurrency.trim().toUpperCase()
        : existing.account_currency;
    const accountBalance =
      parsed.data.accountBalance !== undefined
        ? sanitizePositiveNumericString(parsed.data.accountBalance, existing.account_balance)
        : existing.account_balance;
    const riskMode =
      parsed.data.riskMode === 'money' || parsed.data.riskMode === 'percent'
        ? parsed.data.riskMode
        : existing.risk_mode;
    const riskValue =
      parsed.data.riskValue !== undefined
        ? sanitizePositiveNumericString(parsed.data.riskValue, existing.risk_value)
        : existing.risk_value;
    const dailyDrawdownPct =
      parsed.data.dailyDrawdownPct !== undefined
        ? sanitizeOptionalPctString(parsed.data.dailyDrawdownPct)
        : existing.daily_drawdown_pct;

    const now = Date.now();
    await env.DB.prepare(
      `UPDATE account_profiles
       SET name = ?, broker_tag = ?, account_currency = ?, account_balance = ?,
           risk_mode = ?, risk_value = ?, daily_drawdown_pct = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    )
      .bind(
        name,
        brokerTag,
        accountCurrency,
        accountBalance,
        riskMode,
        riskValue,
        dailyDrawdownPct,
        now,
        profileId,
        auth.user.id,
      )
      .run();

    const profiles = await listUserProfiles(env.DB, auth.user.id);
    const updated = profiles.find((p) => p.id === profileId) ?? null;

    return jsonResponse({ profile: updated, profiles });
  } catch (err) {
    console.error(JSON.stringify({ event: 'profiles_update_error', error: String(err) }));
    return jsonResponse({ error: 'Failed to update profile', code: 'SERVER_ERROR' }, 500);
  }
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { request, env, params } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  const auth = await requireProUser(request, env);
  if (!auth.ok) return auth.response;

  const profileId = (params?.id ?? '').trim();
  if (!profileId || profileId.length > 64) {
    return jsonResponse({ error: 'Invalid profile id', code: 'INVALID_ID' }, 400);
  }

  try {
    const owned = await env.DB.prepare(
      'SELECT id FROM account_profiles WHERE id = ? AND user_id = ? LIMIT 1',
    )
      .bind(profileId, auth.user.id)
      .first<{ id: string }>();

    if (!owned) {
      return jsonResponse({ error: 'Profile not found', code: 'NOT_FOUND' }, 404);
    }

    // Explicitly delete specs first (safe even if SQLite foreign_keys PRAGMA is off)
    await env.DB.prepare('DELETE FROM profile_instrument_specs WHERE profile_id = ?')
      .bind(profileId)
      .run();
    await env.DB.prepare('DELETE FROM account_profiles WHERE id = ? AND user_id = ?')
      .bind(profileId, auth.user.id)
      .run();

    const profiles = await listUserProfiles(env.DB, auth.user.id);
    return jsonResponse({ ok: true, profiles });
  } catch (err) {
    console.error(JSON.stringify({ event: 'profiles_delete_error', error: String(err) }));
    return jsonResponse({ error: 'Failed to delete profile', code: 'SERVER_ERROR' }, 500);
  }
}
