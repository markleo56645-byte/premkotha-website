-- PremKotha PostgreSQL schema (v2 — this is what the app actually creates).
-- The app creates these tables automatically on first run when
-- DATABASE_URL is set (see src/lib/store.ts); this file is reference.

CREATE TABLE IF NOT EXISTS pk_series (
  id TEXT PRIMARY KEY,
  ord INTEGER NOT NULL DEFAULT 0,
  lang TEXT NOT NULL DEFAULT 'bn',
  published BOOLEAN NOT NULL DEFAULT true,
  data JSONB NOT NULL          -- full series incl. episodes (video URLs)
);

CREATE TABLE IF NOT EXISTS pk_accounts (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  password_hash TEXT,          -- scrypt salt:hash; NULL for Google-only
  google_sub TEXT UNIQUE,
  state JSONB NOT NULL,        -- coins, vipUntil, unlocks, saved, progress, check-in
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pk_guests (
  id TEXT PRIMARY KEY,
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pk_sessions (
  token_hash TEXT PRIMARY KEY, -- sha256 of the cookie token
  account_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS pk_payments (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,      -- account id or guest:<id>
  pack_id TEXT NOT NULL,
  method TEXT NOT NULL,        -- bkash | nagad
  phone TEXT NOT NULL,
  trx_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pk_settings (
  key TEXT PRIMARY KEY,        -- 'main'
  data JSONB NOT NULL          -- VIP/coin prices, bKash/Nagad numbers, rewards
);

-- Indexes (v3): catalogue order, session lookup/expiry, payment lists.
CREATE INDEX IF NOT EXISTS pk_series_pub_lang_ord ON pk_series (published, lang, ord);
CREATE INDEX IF NOT EXISTS pk_sessions_account ON pk_sessions (account_id);
CREATE INDEX IF NOT EXISTS pk_sessions_expires ON pk_sessions (expires_at);
CREATE INDEX IF NOT EXISTS pk_payments_owner ON pk_payments (owner_id);
CREATE INDEX IF NOT EXISTS pk_payments_status_created ON pk_payments (status, created_at);
CREATE INDEX IF NOT EXISTS pk_payments_trx ON pk_payments (trx_id);
CREATE INDEX IF NOT EXISTS pk_guests_updated ON pk_guests (updated_at);
