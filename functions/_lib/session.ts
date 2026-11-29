import { generateOpaqueToken, sha256Hex } from './crypto';
import type { D1Database, Env, PublicUser, UserRow } from './env';

export const SESSION_COOKIE_NAME = 'lm_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_JSON_BODY_BYTES = 16_384;

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

export async function readBoundedJson<T = Record<string, unknown>>(
  request: Request,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Payload too large', code: 'PAYLOAD_TOO_LARGE' }, 413),
    };
  }
  try {
    const raw = await request.text();
    if (raw.length > MAX_JSON_BODY_BYTES) {
      return {
        ok: false,
        response: jsonResponse({ error: 'Payload too large', code: 'PAYLOAD_TOO_LARGE' }, 413),
      };
    }
    const parsed = (raw ? JSON.parse(raw) : {}) as T;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {
        ok: false,
        response: jsonResponse({ error: 'Invalid JSON body', code: 'INVALID_BODY' }, 400),
      };
    }
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      response: jsonResponse({ error: 'Malformed JSON body', code: 'INVALID_BODY' }, 400),
    };
  }
}

export function assertSameOrigin(request: Request, env: Env): Response | null {
  const origin = request.headers.get('origin');
  if (!origin) return null; // non-browser or same-origin navigation without Origin header
  try {
    const reqOrigin = new URL(request.url).origin;
    const allowedOrigins = new Set<string>([reqOrigin]);
    if (env.APP_ORIGIN) {
      allowedOrigins.add(new URL(env.APP_ORIGIN).origin);
    }
    if (!allowedOrigins.has(origin)) {
      return jsonResponse({ error: 'Forbidden origin', code: 'CSRF_FORBIDDEN' }, 403);
    }
    return null;
  } catch {
    return jsonResponse({ error: 'Forbidden origin', code: 'CSRF_FORBIDDEN' }, 403);
  }
}

export function parseCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function buildSessionCookie(token: string, requestUrl: string, maxAgeSeconds: number): string {
  const isHttps = new URL(requestUrl).protocol === 'https:';
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

export function clearSessionCookie(requestUrl: string): string {
  return buildSessionCookie('', requestUrl, 0);
}

export function isUserPro(row: Pick<UserRow, 'plan' | 'subscription_ends_at'>, now = Date.now()): boolean {
  if (row.plan !== 'pro') return false;
  if (row.subscription_ends_at === null || row.subscription_ends_at === undefined) return true;
  return row.subscription_ends_at > now;
}

export function serializeUser(row: UserRow): PublicUser {
  const pro = isUserPro(row);
  return {
    id: row.id,
    email: row.email,
    nickname: row.nickname,
    emailVerified: row.email_verified === 1,
    plan: pro ? 'pro' : 'free',
    isPro: pro,
    subscriptionStatus: row.subscription_status,
    subscriptionEndsAt: row.subscription_ends_at,
    quickCopyEnabled: pro && row.quick_copy_enabled === 1,
    quickCopyLotStep: row.quick_copy_lot_step === 'exact' ? 'exact' : '0.01',
  };
}

export async function createSession(
  db: D1Database,
  userId: string,
  requestUrl: string,
): Promise<{ cookie: string; sessionId: string }> {
  const sessionId = crypto.randomUUID();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  await db
    .prepare(
      'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(sessionId, userId, tokenHash, expiresAt, now)
    .run();

  return {
    sessionId,
    cookie: buildSessionCookie(rawToken, requestUrl, SESSION_TTL_MS / 1000),
  };
}

export async function revokeCurrentSession(db: D1Database, request: Request): Promise<void> {
  const rawToken = parseCookie(request.headers.get('cookie'), SESSION_COOKIE_NAME);
  if (!rawToken) return;
  const tokenHash = await sha256Hex(rawToken);
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
}

export async function getAuthenticatedUser(
  request: Request,
  db: D1Database,
): Promise<UserRow | null> {
  const rawToken = parseCookie(request.headers.get('cookie'), SESSION_COOKIE_NAME);
  if (!rawToken || rawToken.length < 32) return null;

  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();

  const row = await db
    .prepare(
      `SELECT u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?
       LIMIT 1`,
    )
    .bind(tokenHash, now)
    .first<UserRow>();

  return row ?? null;
}

export async function requireUser(
  request: Request,
  env: Env,
): Promise<{ ok: true; user: UserRow } | { ok: false; response: Response }> {
  if (!env.DB) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Database unavailable', code: 'DB_UNAVAILABLE' }, 503),
    };
  }
  const user = await getAuthenticatedUser(request, env.DB);
  if (!user) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Authentication required', code: 'AUTH_REQUIRED' }, 401),
    };
  }
  return { ok: true, user };
}

export async function requireProUser(
  request: Request,
  env: Env,
): Promise<{ ok: true; user: UserRow } | { ok: false; response: Response }> {
  const auth = await requireUser(request, env);
  if (!auth.ok) return auth;
  if (!isUserPro(auth.user)) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Pro subscription required', code: 'PRO_REQUIRED' }, 403),
    };
  }
  return auth;
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local'
  );
}

export async function checkRateLimit(
  db: D1Database,
  key: string,
  maxHits: number,
  windowMs: number,
): Promise<boolean> {
  const now = Date.now();
  const existing = await db
    .prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ count: number; reset_at: number }>();

  if (!existing || existing.reset_at <= now) {
    await db
      .prepare(
        `INSERT INTO rate_limits (key, count, reset_at)
         VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at`,
      )
      .bind(key, now + windowMs)
      .run();
    return true;
  }

  if (existing.count >= maxHits) {
    return false;
  }

  await db
    .prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?')
    .bind(key)
    .run();
  return true;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

export function sanitizeNickname(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 32);
}
