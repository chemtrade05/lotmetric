export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch?<T = unknown>(statements: D1PreparedStatement[]): Promise<T[]>;
}

export interface Env {
  DB: D1Database;
  APP_ORIGIN?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  PADDLE_API_KEY?: string;
  PADDLE_CLIENT_TOKEN?: string;
  PADDLE_WEBHOOK_SECRET?: string;
  PADDLE_PRICE_MONTHLY_ID?: string;
  PADDLE_PRICE_ANNUAL_ID?: string;
  PADDLE_ENVIRONMENT?: string;
  BILLING_PROVIDER?: string;
  BILLING_WEBHOOK_SECRET?: string;
  BILLING_CHECKOUT_MONTHLY_URL?: string;
  BILLING_CHECKOUT_ANNUAL_URL?: string;
  BILLING_PORTAL_URL?: string;
}

export interface PagesContext {
  request: Request;
  env: Env;
  params?: Record<string, string>;
  waitUntil?: (promise: Promise<unknown>) => void;
}

export interface UserRow {
  id: string;
  email: string;
  nickname: string;
  password_hash: string;
  password_salt: string;
  email_verified: number;
  plan: 'free' | 'pro';
  subscription_status: string;
  subscription_ends_at: number | null;
  billing_provider: string | null;
  billing_customer_id: string | null;
  billing_subscription_id: string | null;
  quick_copy_enabled: number;
  quick_copy_lot_step: '0.01' | 'exact';
  created_at: number;
  updated_at: number;
}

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

export interface AccountProfileRow {
  id: string;
  user_id: string;
  name: string;
  broker_tag: string;
  account_currency: string;
  account_balance: string;
  risk_mode: 'percent' | 'money';
  risk_value: string;
  daily_drawdown_pct: string;
  sort_order: number;
  created_at: number;
  updated_at: number;
}

export interface InstrumentSpecRow {
  id: string;
  profile_id: string;
  instrument_id: string;
  contract_size: string;
  pip_size: string;
  price_decimals: number | null;
  updated_at: number;
}
