import type { PagesContext } from '../../../../_lib/env';
import {
  MAX_SPECS_PER_PROFILE,
  listUserProfiles,
  sanitizePositiveNumericString,
} from '../../../../_lib/profiles';
import {
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  requireProUser,
} from '../../../../_lib/session';

const INSTRUMENT_ID_RE = /^[A-Z0-9]{2,16}$/;

export async function onRequestPut(context: PagesContext): Promise<Response> {
  const { request, env, params } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  const auth = await requireProUser(request, env);
  if (!auth.ok) return auth.response;

  const profileId = (params?.id ?? '').trim();
  const instrumentId = (params?.instrumentId ?? '').trim().toUpperCase();
  if (!profileId || profileId.length > 64 || !INSTRUMENT_ID_RE.test(instrumentId)) {
    return jsonResponse({ error: 'Invalid profile or instrument id', code: 'INVALID_ID' }, 400);
  }

  const parsed = await readBoundedJson<{
    contractSize?: unknown;
    pipSize?: unknown;
    priceDecimals?: unknown;
  }>(request);
  if (!parsed.ok) return parsed.response;

  const contractSize = sanitizePositiveNumericString(parsed.data.contractSize, '');
  const pipSize = sanitizePositiveNumericString(parsed.data.pipSize, '');
  if (!contractSize || !pipSize) {
    return jsonResponse(
      { error: 'Valid positive contractSize and pipSize are required', code: 'INVALID_SPEC' },
      400,
    );
  }

  const priceDecimals =
    parsed.data.priceDecimals === null || parsed.data.priceDecimals === undefined
      ? null
      : typeof parsed.data.priceDecimals === 'number' &&
          Number.isInteger(parsed.data.priceDecimals) &&
          parsed.data.priceDecimals >= 0 &&
          parsed.data.priceDecimals <= 6
        ? parsed.data.priceDecimals
        : null;

  try {
    const owned = await env.DB.prepare(
      'SELECT id FROM account_profiles WHERE id = ? AND user_id = ? LIMIT 1',
    )
      .bind(profileId, auth.user.id)
      .first<{ id: string }>();

    if (!owned) {
      return jsonResponse({ error: 'Profile not found', code: 'NOT_FOUND' }, 404);
    }

    const specCount = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM profile_instrument_specs WHERE profile_id = ?',
    )
      .bind(profileId)
      .first<{ cnt: number }>();

    const existingSpec = await env.DB.prepare(
      'SELECT id FROM profile_instrument_specs WHERE profile_id = ? AND instrument_id = ? LIMIT 1',
    )
      .bind(profileId, instrumentId)
      .first<{ id: string }>();

    if (!existingSpec && Number(specCount?.cnt ?? 0) >= MAX_SPECS_PER_PROFILE) {
      return jsonResponse({ error: 'Spec override limit reached', code: 'SPEC_LIMIT' }, 400);
    }

    const now = Date.now();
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

    await env.DB.prepare('UPDATE account_profiles SET updated_at = ? WHERE id = ? AND user_id = ?')
      .bind(now, profileId, auth.user.id)
      .run();

    const profiles = await listUserProfiles(env.DB, auth.user.id);
    return jsonResponse({ ok: true, profiles });
  } catch (err) {
    console.error(JSON.stringify({ event: 'spec_upsert_error', error: String(err) }));
    return jsonResponse({ error: 'Failed to save instrument spec', code: 'SERVER_ERROR' }, 500);
  }
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { request, env, params } = context;
  const csrfErr = assertSameOrigin(request, env);
  if (csrfErr) return csrfErr;

  const auth = await requireProUser(request, env);
  if (!auth.ok) return auth.response;

  const profileId = (params?.id ?? '').trim();
  const instrumentId = (params?.instrumentId ?? '').trim().toUpperCase();
  if (!profileId || !INSTRUMENT_ID_RE.test(instrumentId)) {
    return jsonResponse({ error: 'Invalid profile or instrument id', code: 'INVALID_ID' }, 400);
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

    await env.DB.prepare(
      'DELETE FROM profile_instrument_specs WHERE profile_id = ? AND instrument_id = ?',
    )
      .bind(profileId, instrumentId)
      .run();

    const profiles = await listUserProfiles(env.DB, auth.user.id);
    return jsonResponse({ ok: true, profiles });
  } catch (err) {
    console.error(JSON.stringify({ event: 'spec_delete_error', error: String(err) }));
    return jsonResponse({ error: 'Failed to reset instrument spec', code: 'SERVER_ERROR' }, 500);
  }
}
