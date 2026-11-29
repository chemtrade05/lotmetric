import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword, signHmacSha256Hex, verifyPassword } from '../../../functions/_lib/crypto';
import type { Env } from '../../../functions/_lib/env';
import * as loginRoute from '../../../functions/api/auth/login';
import * as logoutRoute from '../../../functions/api/auth/logout';
import * as meRoute from '../../../functions/api/auth/me';
import * as registerRoute from '../../../functions/api/auth/register';
import * as webhookRoute from '../../../functions/api/billing/webhook';
import * as preferencesRoute from '../../../functions/api/preferences';
import * as profileIdRoute from '../../../functions/api/profiles/[id]';
import * as profileSpecRoute from '../../../functions/api/profiles/[id]/specs/[instrumentId]';
import * as profilesRoute from '../../../functions/api/profiles/index';
import { createLocalSqliteD1 } from '../../../scripts/localSqliteD1';
import { formatTerminalLotValue, formatTerminalPriceValue } from '../../services/api';

function extractCookiePair(setCookie: string | null): string {
  if (!setCookie) return '';
  return setCookie.split(';')[0] ?? '';
}

function makeJsonReq(
  path: string,
  method: string,
  body?: unknown,
  cookie?: string,
  origin = 'https://lotmetric.trade',
): Request {
  const headers: Record<string, string> = {
    Origin: origin,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;

  return new Request(`https://lotmetric.trade${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('LotMetric Pro Zero-Trust Security, Auth, Profiles & Quick-Copy', () => {
  let env: Env;
  let closeDb: () => void;

  beforeEach(() => {
    const sqlite = createLocalSqliteD1(':memory:');
    closeDb = sqlite.close;
    env = {
      DB: sqlite.d1,
      APP_ORIGIN: 'https://lotmetric.trade',
      PADDLE_WEBHOOK_SECRET: 'pdl_ntfset_test_secret_256bit',
    };
  });

  afterEach(() => {
    closeDb();
  });

  it('hashes passwords with unique salts (PBKDF2-SHA256) and verifies in constant time', async () => {
    const h1 = await hashPassword('SuperSecret!42');
    const h2 = await hashPassword('SuperSecret!42');
    expect(h1.saltHex).not.toBe(h2.saltHex);
    expect(h1.hashHex).not.toBe(h2.hashHex);
    expect(await verifyPassword('SuperSecret!42', h1.hashHex, h1.saltHex)).toBe(true);
    expect(await verifyPassword('WrongPassword!42', h1.hashHex, h1.saltHex)).toBe(false);
  });

  it('registers safely with HttpOnly Secure cookie, blocks duplicates, and hides password hashes', async () => {
    const regRes = await registerRoute.onRequestPost({
      request: makeJsonReq('/api/auth/register', 'POST', {
        email: 'Trader@Example.com',
        nickname: 'AlexTrader',
        password: 'StrongPassword123',
        locale: 'ru',
      }),
      env,
    });
    expect(regRes.status).toBe(201);
    const setCookie = regRes.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Lax');

    const regBody = (await regRes.json()) as { user: Record<string, unknown> };
    expect(regBody.user.email).toBe('trader@example.com');
    expect(regBody.user.nickname).toBe('AlexTrader');
    expect(regBody.user.plan).toBe('free');
    expect(regBody.user.isPro).toBe(false);
    expect(regBody.user.password_hash).toBeUndefined();
    expect(regBody.user.password_salt).toBeUndefined();

    // Case-insensitive duplicate email must be rejected with 409
    const dupRes = await registerRoute.onRequestPost({
      request: makeJsonReq('/api/auth/register', 'POST', {
        email: 'TRADER@example.com',
        nickname: 'Copycat',
        password: 'AnotherPassword123',
      }),
      env,
    });
    expect(dupRes.status).toBe(409);

    // Rejects cross-origin CSRF mutation
    const csrfRes = await loginRoute.onRequestPost({
      request: makeJsonReq(
        '/api/auth/login',
        'POST',
        { email: 'trader@example.com', password: 'StrongPassword123' },
        undefined,
        'https://evil-attacker.test',
      ),
      env,
    });
    expect(csrfRes.status).toBe(403);
  });

  it('enforces server-side Pro gate (403 PRO_REQUIRED for Free users) and activates Pro ONLY via signed HMAC webhook', async () => {
    const regRes = await registerRoute.onRequestPost({
      request: makeJsonReq('/api/auth/register', 'POST', {
        email: 'freeuser@example.com',
        nickname: 'FreeTrader',
        password: 'StrongPassword123',
      }),
      env,
    });
    const cookie = extractCookiePair(regRes.headers.get('set-cookie'));
    const { user } = (await regRes.json()) as { user: { id: string } };

    // Unauthenticated call -> 401
    const unauthRes = await profilesRoute.onRequestPost({
      request: makeJsonReq('/api/profiles', 'POST', { name: 'Hack' }),
      env,
    });
    expect(unauthRes.status).toBe(401);

    // Free user calling Pro endpoints directly via DevTools fetch -> strictly 403 PRO_REQUIRED
    const freeProfileRes = await profilesRoute.onRequestPost({
      request: makeJsonReq('/api/profiles', 'POST', { name: 'FTMO 100k' }, cookie),
      env,
    });
    expect(freeProfileRes.status).toBe(403);

    const freePrefRes = await preferencesRoute.onRequestPatch({
      request: makeJsonReq('/api/preferences', 'PATCH', { quickCopyEnabled: true }, cookie),
      env,
    });
    expect(freePrefRes.status).toBe(403);

    // Forged Paddle webhook with wrong HMAC signature -> 401 UNAUTHORIZED
    const tsNow = Math.floor(Date.now() / 1000);
    const webhookPayload = JSON.stringify({
      event_id: 'evt_paddle_1001',
      event_type: 'subscription.activated',
      occurred_at: new Date().toISOString(),
      data: {
        id: 'sub_01h_paddle_999',
        status: 'active',
        customer_id: 'ctm_01h_555',
        custom_data: {
          user_id: user.id,
          user_email: 'freeuser@example.com',
        },
        current_billing_period: {
          ends_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        },
      },
    });
    const forgedRes = await webhookRoute.onRequestPost({
      request: new Request('https://lotmetric.trade/api/billing/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Paddle-Signature': `ts=${tsNow};h1=deadbeef`,
        },
        body: webhookPayload,
      }),
      env,
    });
    expect(forgedRes.status).toBe(401);

    // Stale replay timestamp (> 5 min old) even with mathematically valid HMAC -> rejected 401
    const staleTs = tsNow - 600;
    const staleH1 = await signHmacSha256Hex(`${staleTs}:${webhookPayload}`, env.PADDLE_WEBHOOK_SECRET!);
    const staleRes = await webhookRoute.onRequestPost({
      request: new Request('https://lotmetric.trade/api/billing/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Paddle-Signature': `ts=${staleTs};h1=${staleH1}`,
        },
        body: webhookPayload,
      }),
      env,
    });
    expect(staleRes.status).toBe(401);

    // Valid cryptographically signed Paddle webhook -> upgrades user to Pro cleanly
    const validH1 = await signHmacSha256Hex(`${tsNow}:${webhookPayload}`, env.PADDLE_WEBHOOK_SECRET!);
    const validPaddleHeader = `ts=${tsNow};h1=${validH1}`;
    const okHookRes = await webhookRoute.onRequestPost({
      request: new Request('https://lotmetric.trade/api/billing/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Paddle-Signature': validPaddleHeader,
        },
        body: webhookPayload,
      }),
      env,
    });
    expect(okHookRes.status).toBe(200);

    // Duplicate replay is safely idempotent
    const dupHookRes = await webhookRoute.onRequestPost({
      request: new Request('https://lotmetric.trade/api/billing/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Paddle-Signature': validPaddleHeader,
        },
        body: webhookPayload,
      }),
      env,
    });
    expect(((await dupHookRes.json()) as { duplicate?: boolean }).duplicate).toBe(true);

    // Now /api/auth/me confirms server-verified Pro + allows profile & quick-copy writes
    const meRes = await meRoute.onRequestGet({
      request: makeJsonReq('/api/auth/me', 'GET', undefined, cookie),
      env,
    });
    const meBody = (await meRes.json()) as { user: { isPro: boolean; plan: string } };
    expect(meBody.user.isPro).toBe(true);
    expect(meBody.user.plan).toBe('pro');

    const prefRes = await preferencesRoute.onRequestPatch({
      request: makeJsonReq(
        '/api/preferences',
        'PATCH',
        { quickCopyEnabled: true, quickCopyLotStep: 'exact' },
        cookie,
      ),
      env,
    });
    expect(prefRes.status).toBe(200);
    const prefBody = (await prefRes.json()) as {
      user: { quickCopyEnabled: boolean; quickCopyLotStep: string };
    };
    expect(prefBody.user.quickCopyEnabled).toBe(true);
    expect(prefBody.user.quickCopyLotStep).toBe('exact');

    // Paddle subscription.canceled with expired billing period cleanly downgrades user back to Free
    const cancelPayload = JSON.stringify({
      event_id: 'evt_paddle_1002',
      event_type: 'subscription.canceled',
      occurred_at: new Date().toISOString(),
      data: {
        id: 'sub_01h_paddle_999',
        status: 'canceled',
        customer_id: 'ctm_01h_555',
        current_billing_period: {
          ends_at: new Date(Date.now() - 60_000).toISOString(),
        },
      },
    });
    const cancelH1 = await signHmacSha256Hex(`${tsNow}:${cancelPayload}`, env.PADDLE_WEBHOOK_SECRET!);
    const cancelRes = await webhookRoute.onRequestPost({
      request: new Request('https://lotmetric.trade/api/billing/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Paddle-Signature': `ts=${tsNow};h1=${cancelH1}`,
        },
        body: cancelPayload,
      }),
      env,
    });
    expect(cancelRes.status).toBe(200);

    const meAfterCancel = await meRoute.onRequestGet({
      request: makeJsonReq('/api/auth/me', 'GET', undefined, cookie),
      env,
    });
    const meCancelBody = (await meAfterCancel.json()) as { user: { isPro: boolean; plan: string } };
    expect(meCancelBody.user.isPro).toBe(false);
    expect(meCancelBody.user.plan).toBe('free');
  });

  it('strictly isolates profiles & instrument specs between two Pro users (prevents cross-user read/edit/delete)', async () => {
    const regA = await registerRoute.onRequestPost({
      request: makeJsonReq('/api/auth/register', 'POST', {
        email: 'alice@example.com',
        nickname: 'Alice',
        password: 'AlicePassword123',
      }),
      env,
    });
    const cookieA = extractCookiePair(regA.headers.get('set-cookie'));
    const userA = ((await regA.json()) as { user: { id: string } }).user;

    const regB = await registerRoute.onRequestPost({
      request: makeJsonReq('/api/auth/register', 'POST', {
        email: 'bob@example.com',
        nickname: 'Bob',
        password: 'BobPassword123',
      }),
      env,
    });
    const cookieB = extractCookiePair(regB.headers.get('set-cookie'));
    const userB = ((await regB.json()) as { user: { id: string } }).user;

    // Grant Pro directly in DB to both Alice and Bob
    await env.DB.prepare("UPDATE users SET plan = 'pro', subscription_status = 'active' WHERE id IN (?, ?)")
      .bind(userA.id, userB.id)
      .run();

    // Alice creates FTMO 100k profile with custom NGAS contract spec
    const createRes = await profilesRoute.onRequestPost({
      request: makeJsonReq(
        '/api/profiles',
        'POST',
        {
          name: 'FTMO 100k',
          brokerTag: 'FTMO',
          accountCurrency: 'USD',
          accountBalance: '100000',
          riskMode: 'percent',
          riskValue: '1',
          dailyDrawdownPct: '5',
        },
        cookieA,
      ),
      env,
    });
    expect(createRes.status).toBe(201);
    const createdProfile = ((await createRes.json()) as { profile: { id: string } }).profile;

    const specRes = await profileSpecRoute.onRequestPut({
      request: makeJsonReq(
        `/api/profiles/${createdProfile.id}/specs/NGAS`,
        'PUT',
        { contractSize: '1000', pipSize: '0.01', priceDecimals: 2 },
        cookieA,
      ),
      env,
      params: { id: createdProfile.id, instrumentId: 'NGAS' },
    });
    expect(specRes.status).toBe(200);

    // Bob tries to list, edit, overwrite specs, or delete Alice's profile -> ALL blocked!
    const bobList = await profilesRoute.onRequestGet({
      request: makeJsonReq('/api/profiles', 'GET', undefined, cookieB),
      env,
    });
    expect(((await bobList.json()) as { profiles: unknown[] }).profiles).toHaveLength(0);

    const bobPatch = await profileIdRoute.onRequestPatch({
      request: makeJsonReq(`/api/profiles/${createdProfile.id}`, 'PATCH', { accountBalance: '1' }, cookieB),
      env,
      params: { id: createdProfile.id },
    });
    expect(bobPatch.status).toBe(404);

    const bobSpecPut = await profileSpecRoute.onRequestPut({
      request: makeJsonReq(
        `/api/profiles/${createdProfile.id}/specs/NGAS`,
        'PUT',
        { contractSize: '999999', pipSize: '0.1' },
        cookieB,
      ),
      env,
      params: { id: createdProfile.id, instrumentId: 'NGAS' },
    });
    expect(bobSpecPut.status).toBe(404);

    const bobDelete = await profileIdRoute.onRequestDelete({
      request: makeJsonReq(`/api/profiles/${createdProfile.id}`, 'DELETE', undefined, cookieB),
      env,
      params: { id: createdProfile.id },
    });
    expect(bobDelete.status).toBe(404);

    // Verify Alice's profile & spec are completely intact
    const aliceMe = await meRoute.onRequestGet({
      request: makeJsonReq('/api/auth/me', 'GET', undefined, cookieA),
      env,
    });
    const aliceData = (await aliceMe.json()) as {
      profiles: Array<{ accountBalance: string; specs: Record<string, { contractSize: string; priceDecimals: number }> }>;
    };
    expect(aliceData.profiles).toHaveLength(1);
    expect(aliceData.profiles[0].accountBalance).toBe('100000');
    expect(aliceData.profiles[0].specs.NGAS.contractSize).toBe('1000');
    expect(aliceData.profiles[0].specs.NGAS.priceDecimals).toBe(2);

    // Logout revokes session server-side so stale cookie stops working immediately
    await logoutRoute.onRequestPost({
      request: makeJsonReq('/api/auth/logout', 'POST', undefined, cookieA),
      env,
    });
    const afterLogout = await profilesRoute.onRequestGet({
      request: makeJsonReq('/api/profiles', 'GET', undefined, cookieA),
      env,
    });
    expect(afterLogout.status).toBe(401);
  });

  it('formats MT4/MT5/cTrader Quick-Copy values with strict dot decimals and zero clutter', () => {
    expect(formatTerminalLotValue(0.4, '0.01')).toBe('0.40');
    expect(formatTerminalLotValue(0.416, '0.01')).toBe('0.42');
    expect(formatTerminalLotValue(0.416, 'exact')).toBe('0.416');
    expect(formatTerminalLotValue(0.004, '0.01')).toBe('0.004'); // never truncates micro lot to 0.00
    expect(formatTerminalPriceValue(1.09325, 5)).toBe('1.09325');
    expect(formatTerminalPriceValue(3.491, 2)).toBe('3.49');
    expect(formatTerminalPriceValue(null, 5)).toBe('');
  });
});
