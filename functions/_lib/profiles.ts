import type { AccountProfileRow, D1Database, InstrumentSpecRow } from './env';

export interface SerializedInstrumentSpec {
  instrumentId: string;
  contractSize: string;
  pipSize: string;
  priceDecimals: number | null;
  updatedAt: number;
}

export interface SerializedAccountProfile {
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
  specs: Record<string, SerializedInstrumentSpec>;
}

export const MAX_PROFILES_PER_USER = 15;
export const MAX_SPECS_PER_PROFILE = 80;

export function sanitizePositiveNumericString(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return fallback;
  const cleaned = String(raw).trim().replace(',', '.');
  if (!/^\d{1,12}(\.\d{1,8})?$/.test(cleaned)) return fallback;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return cleaned;
}

export function sanitizeOptionalPctString(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  const cleaned = String(raw).trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(cleaned)) return '';
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 100) return '';
  return cleaned;
}

export async function listUserProfiles(
  db: D1Database,
  userId: string,
): Promise<SerializedAccountProfile[]> {
  const profilesRes = await db
    .prepare(
      `SELECT * FROM account_profiles
       WHERE user_id = ?
       ORDER BY sort_order ASC, created_at ASC`,
    )
    .bind(userId)
    .all<AccountProfileRow>();

  const rows = profilesRes.results ?? [];
  if (rows.length === 0) return [];

  const specsRes = await db
    .prepare(
      `SELECT s.*
       FROM profile_instrument_specs s
       JOIN account_profiles p ON p.id = s.profile_id
       WHERE p.user_id = ?`,
    )
    .bind(userId)
    .all<InstrumentSpecRow>();

  const specsByProfile = new Map<string, Record<string, SerializedInstrumentSpec>>();
  for (const s of specsRes.results ?? []) {
    const bucket = specsByProfile.get(s.profile_id) ?? {};
    bucket[s.instrument_id] = {
      instrumentId: s.instrument_id,
      contractSize: s.contract_size,
      pipSize: s.pip_size,
      priceDecimals: s.price_decimals,
      updatedAt: s.updated_at,
    };
    specsByProfile.set(s.profile_id, bucket);
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    brokerTag: row.broker_tag,
    accountCurrency: row.account_currency,
    accountBalance: row.account_balance,
    riskMode: row.risk_mode === 'money' ? 'money' : 'percent',
    riskValue: row.risk_value,
    dailyDrawdownPct: row.daily_drawdown_pct,
    sortOrder: row.sort_order,
    updatedAt: row.updated_at,
    specs: specsByProfile.get(row.id) ?? {},
  }));
}
