-- PremKotha PostgreSQL schema (production database, next step).
-- v1 runs on the JSON store in src/lib/store.ts; when DATABASE_URL is set
-- on Render, create these tables and swap the data-access layer to queries.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  phone         TEXT UNIQUE,
  name          TEXT NOT NULL DEFAULT 'অতিথি দর্শক',
  coins         INTEGER NOT NULL DEFAULT 0,
  vip_until     TIMESTAMPTZ,
  checkin_day   INTEGER NOT NULL DEFAULT 0,
  last_checkin  DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS series (
  id              TEXT PRIMARY KEY,
  title_bn        TEXT NOT NULL,
  title_hi        TEXT NOT NULL,
  hook_bn         TEXT NOT NULL DEFAULT '',
  hook_hi         TEXT NOT NULL DEFAULT '',
  genre_bn        TEXT NOT NULL DEFAULT '',
  genre_hi        TEXT NOT NULL DEFAULT '',
  lang            TEXT NOT NULL CHECK (lang IN ('bn','hi')),
  poster_url      TEXT,
  poster_gradient TEXT,
  free_episodes   INTEGER NOT NULL DEFAULT 5,
  coin_cost       INTEGER NOT NULL DEFAULT 10,
  published       BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS episodes (
  id            SERIAL PRIMARY KEY,
  series_id     TEXT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  n             INTEGER NOT NULL,
  title_bn      TEXT NOT NULL DEFAULT '',
  title_hi      TEXT NOT NULL DEFAULT '',
  video_url     TEXT NOT NULL,  -- HLS (.m3u8) URL in separate storage/CDN
  duration_sec  INTEGER NOT NULL DEFAULT 90,
  subtitle_bn   TEXT NOT NULL DEFAULT '',
  subtitle_hi   TEXT NOT NULL DEFAULT '',
  UNIQUE (series_id, n)
);

CREATE TABLE IF NOT EXISTS unlocks (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  series_id   TEXT NOT NULL,
  episode_n   INTEGER NOT NULL,
  method      TEXT NOT NULL CHECK (method IN ('coin','ad','vip')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, series_id, episode_n)
);

CREATE TABLE IF NOT EXISTS saved_series (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  series_id TEXT NOT NULL,
  PRIMARY KEY (user_id, series_id)
);

CREATE TABLE IF NOT EXISTS watch_progress (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  series_id   TEXT NOT NULL,
  episode_n   INTEGER NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, series_id)
);

CREATE TABLE IF NOT EXISTS payment_requests (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER REFERENCES users(id),
  pack_id     TEXT NOT NULL,
  method      TEXT NOT NULL CHECK (method IN ('bkash','nagad')),
  phone       TEXT NOT NULL,
  trx_id      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending','approved','rejected')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
