import Decimal from 'decimal.js';

export interface PublicUser {
  id: string;
  email: string;
  nickname: string;
  emailVerified: boolean;
  plan: 'free' | 'pro';
  isPro: boolean;
  subscriptionStatus: string;
  subscriptionEndsAt: number | null;
  quickCopyEnabled: boolean;
  quickCopyLotStep: '0.01' | 'exact';
}

export interface InstrumentSpecOverride {
  instrumentId: string;
  contractSize: string;
  pipSize: string;
  priceDecimals: number | null;
  updatedAt: number;
}

export interface AccountProfile {
  id: string;
  name: string;
  brokerTag: string;
  accountCurrency: string;
  accountBalance: string;
  riskMode: 'percent' | 'money';
  riskValue: string;
  dailyDrawdownPct: string;
  sortOrder: number;
  updatedAt: number;
  specs: Record<string, InstrumentSpecOverride>;
}

export interface ApiErrorPayload {
  error: string;
  code?: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as T & ApiErrorPayload;
  if (!res.ok) {
    throw new ApiError(res.status, data.error || 'Request failed', data.code || 'API_ERROR');
  }
  return data;
}

/**
 * Formats a numeric order field strictly for direct paste into MT4 / MT5 / cTrader tickets:
 * dot decimal separator (`.`), zero currency signs, zero thousands spaces.
 */
export function formatTerminalLotValue(lots: number, step: '0.01' | 'exact'): string {
  if (!Number.isFinite(lots) || lots <= 0) return '';
  const d = new Decimal(lots);
  if (step === '0.01') {
    const rounded = d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    // Avoid rounding micro positions like 0.004 lots down to 0.00 — preserve 0.01 minimum or 3 decimals
    if (rounded.lte(0)) {
      return d.toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toFixed(3);
    }
    return rounded.toFixed(2);
  }
  return d.toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toFixed(3);
}

export function formatTerminalPriceValue(price: number | null, priceDecimals: number): string {
  if (price === null || !Number.isFinite(price) || price <= 0) return '';
  return new Decimal(price).toFixed(priceDecimals);
}

export const saasApi = {
  getSession() {
    return apiRequest<{
      user: PublicUser | null;
      profiles: AccountProfile[];
      billingConfigured: boolean;
      paddleClientToken?: string | null;
      paddleEnvironment?: 'sandbox' | 'production';
    }>('/api/auth/me', { method: 'GET' });
  },

  register(payload: { email: string; nickname: string; password: string; locale: 'ru' | 'en' }) {
    return apiRequest<{
      user: PublicUser;
      profiles: AccountProfile[];
      verificationEmailSent: boolean;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return apiRequest<{
      user: PublicUser;
      profiles: AccountProfile[];
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout() {
    return apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  verifyEmail(token: string) {
    return apiRequest<{ ok: boolean; user: PublicUser | null }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  resendVerification(locale: 'ru' | 'en') {
    return apiRequest<{ ok: boolean; verificationEmailSent?: boolean }>(
      '/api/auth/resend-verification',
      {
        method: 'POST',
        body: JSON.stringify({ locale }),
      },
    );
  },

  forgotPassword(email: string, locale: 'ru' | 'en') {
    return apiRequest<{ ok: boolean }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email, locale }),
    });
  },

  resetPassword(token: string, password: string) {
    return apiRequest<{ ok: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    });
  },

  updatePreferences(payload: { quickCopyEnabled?: boolean; quickCopyLotStep?: '0.01' | 'exact' }) {
    return apiRequest<{ user: PublicUser }>('/api/preferences', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  createProfile(payload: {
    name: string;
    brokerTag?: string;
    accountCurrency: string;
    accountBalance: string;
    riskMode: 'percent' | 'money';
    riskValue: string;
    dailyDrawdownPct?: string;
    initialSpecs?: Array<{
      instrumentId: string;
      contractSize: string;
      pipSize: string;
      priceDecimals?: number;
    }>;
  }) {
    return apiRequest<{ profile: AccountProfile | null; profiles: AccountProfile[] }>(
      '/api/profiles',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  updateProfile(
    id: string,
    payload: Partial<{
      name: string;
      brokerTag: string;
      accountCurrency: string;
      accountBalance: string;
      riskMode: 'percent' | 'money';
      riskValue: string;
      dailyDrawdownPct: string;
    }>,
  ) {
    return apiRequest<{ profile: AccountProfile | null; profiles: AccountProfile[] }>(
      `/api/profiles/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  deleteProfile(id: string) {
    return apiRequest<{ ok: boolean; profiles: AccountProfile[] }>(
      `/api/profiles/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },

  upsertProfileSpec(
    profileId: string,
    instrumentId: string,
    payload: { contractSize: string; pipSize: string; priceDecimals?: number | null },
  ) {
    return apiRequest<{ ok: boolean; profiles: AccountProfile[] }>(
      `/api/profiles/${encodeURIComponent(profileId)}/specs/${encodeURIComponent(instrumentId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
  },

  resetProfileSpec(profileId: string, instrumentId: string) {
    return apiRequest<{ ok: boolean; profiles: AccountProfile[] }>(
      `/api/profiles/${encodeURIComponent(profileId)}/specs/${encodeURIComponent(instrumentId)}`,
      { method: 'DELETE' },
    );
  },

  createCheckout(interval: 'monthly' | 'annual') {
    return apiRequest<{
      provider?: 'paddle' | 'link';
      url?: string | null;
      transactionId?: string;
      clientToken?: string | null;
      environment?: 'sandbox' | 'production';
    }>('/api/billing/checkout', {
      method: 'POST',
      body: JSON.stringify({ interval }),
    });
  },
};
