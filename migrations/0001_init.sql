-- LotMetric Pro initial schema (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nickname TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  subscription_status TEXT NOT NULL DEFAULT 'inactive',
  subscription_ends_at INTEGER,
  billing_provider TEXT,
  billing_customer_id TEXT,
  billing_subscription_id TEXT,
  quick_copy_enabled INTEGER NOT NULL DEFAULT 0,
  quick_copy_lot_step TEXT NOT NULL DEFAULT '0.01' CHECK (quick_copy_lot_step IN ('0.01', 'exact')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS email_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_tokens_user_id ON email_tokens(user_id);

CREATE TABLE IF NOT EXISTS account_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  broker_tag TEXT NOT NULL DEFAULT '',
  account_currency TEXT NOT NULL DEFAULT 'USD',
  account_balance TEXT NOT NULL DEFAULT '100000',
  risk_mode TEXT NOT NULL DEFAULT 'percent' CHECK (risk_mode IN ('percent', 'money')),
  risk_value TEXT NOT NULL DEFAULT '1',
  daily_drawdown_pct TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_account_profiles_user_id ON account_profiles(user_id, sort_order);

CREATE TABLE IF NOT EXISTS profile_instrument_specs (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES account_profiles(id) ON DELETE CASCADE,
  instrument_id TEXT NOT NULL,
  contract_size TEXT NOT NULL,
  pip_size TEXT NOT NULL,
  price_decimals INTEGER,
  updated_at INTEGER NOT NULL,
  UNIQUE(profile_id, instrument_id)
);

CREATE INDEX IF NOT EXISTS idx_profile_specs_profile_id ON profile_instrument_specs(profile_id);

CREATE TABLE IF NOT EXISTS webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_name TEXT NOT NULL,
  processed_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
