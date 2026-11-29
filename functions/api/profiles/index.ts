import type { PagesContext } from '../../_lib/env';
import {
  MAX_PROFILES_PER_USER,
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
const INSTRUMENT_ID_RE = /^[A-Z0-9]{2,16}$/;

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const auth = await requireProUser(context.request, context.env);
  if (!auth.ok) return auth.response;

  try {
    const profiles = await listUserProfiles(context.env.DB, auth.user.id);
    return jsonResponse({ profiles });
  } catch (err) {
    console.error(JSON.stringify({ event: 'profiles_list_error', error: String(err) }));
    return jsonResponse({ error: 'Failed to load profiles', code: 'SERVER_ERROR' }, 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  const auth = await requireProUser(request, env);
  if (!auth.ok) return auth.response;

  const parsed = await readBoundedJson<{
    name?: unknown;
    brokerTag?: unknown;
    accountCurrency?: unknown;
    accountBalance?: unknown;
    riskMode?: unknown;
    riskValue?: unknown;
    dailyDrawdownPct?: unknown;
    initialSpecs?: unknown;
  }>(request);
  if (!parsed.ok) return parsed.response;

  const name =
    typeof parsed.data.name === 'string'
      ? parsed.data.name.trim().replace(/\s+/g, ' ').slice(0, 40)
      : '';
  if (name.length < 1) {
    return jsonResponse({ error: 'Profile name is required', code: 'INVALID_NAME' }, 400);
  }

  const brokerTag =
    typeof parsed.data.brokerTag === 'string' ? parsed.data.brokerTag.trim().slice(0, 32) : '';
  const accountCurrency =
    typeof parsed.data.accountCurrency === 'string' &&
    CURRENCY_CODE_RE.test(parsed.data.accountCurrency.trim().toUpperCase())
      ? parsed.data.accountCurrency.trim().toUpperCase()
      : 'USD';
  const accountBalance = sanitizePositiveNumericString(parsed.data.accountBalance, '100000');
  const riskMode = parsed.data.riskMode === 'money' ? 'money' : 'percent';
  const riskValue = sanitizePositiveNumericString(parsed.data.riskValue, '1');
  const dailyDrawdownPct = sanitizeOptionalPctString(parsed.data.dailyDrawdownPct);

  try {
    const countRow = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM account_profiles WHERE user_id = ?',
    )
      .bind(auth.user.id)
      .first<{ cnt: number }>();

    const currentCount = Number(countRow?.cnt ?? 0);
    if (currentCount >= MAX_PROFILES_PER_USER) {
      return jsonResponse(
        { error: `Maximum ${MAX_PROFILES_PER_USER} profiles reached`, code: 'PROFILE_LIMIT' },
        400,
      );
    }

    const profileId = crypto.randomUUID();
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO account_profiles (
        id, user_id, name, broker_tag, account_currency, account_balance,
        risk_mode, risk_value, daily_drawdown_pct, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        profileId,
        auth.user.id,
        name,
        brokerTag,
        accountCurrency,
        accountBalance,
        riskMode,
        riskValue,
        dailyDrawdownPct,
        currentCount,
        now,
        now,
      )
      .run();

    // Optionally seed initial per-instrument specs (e.g. from a prop-firm starter preset)
    if (Array.isArray(parsed.data.initialSpecs)) {
      const slice = parsed.data.initialSpecs.slice(0, 40);
      for (const rawSpec of slice) {
        if (typeof rawSpec !== 'object' || rawSpec === null) continue;
        const spec = rawSpec as Record<string, unknown>;
        const instrumentId =
          typeof spec.instrumentId === 'string' ? spec.instrumentId.trim().toUpperCase() : '';
        if (!INSTRUMENT_ID_RE.test(instrumentId)) continue;
        const contractSize = sanitizePositiveNumericString(spec.contractSize, '');
        const pipSize = sanitizePositiveNumericString(spec.pipSize, '');
        if (!contractSize || !pipSize) continue;
        const priceDecimals =
          typeof spec.priceDecimals === 'number' &&
          Number.isInteger(spec.priceDecimals) &&
          spec.priceDecimals >= 0 &&
          spec.priceDecimals <= 6
            ? spec.priceDecimals
            : null;

        await env.DB.prepare(
          `INSERT INTO profile_instrument_specs (
            id, profile_id, instrument_id, contract_size, pip_size, price_decimals, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(profile_id, instrument_id) DO UPDATE SET
            contract_size = excluded.contract_size,
            pip_size = excluded.pip_size,
            price_decimals = excluded.price_decimals,
            updated_at = excluded.updated_at`,
        )
          .bind(crypto.randomUUID(), profileId, instrumentId, contractSize, pipSize, priceDecimals, now)
          .run();
      }
    }

    const profiles = await listUserProfiles(env.DB, auth.user.id);
    const created = profiles.find((p) => p.id === profileId) ?? null;

    return jsonResponse({ profile: created, profiles }, 201);
  } catch (err) {
    console.error(JSON.stringify({ event: 'profiles_create_error', error: String(err) }));
    return jsonResponse({ error: 'Failed to create profile', code: 'SERVER_ERROR' }, 500);
  }
}
