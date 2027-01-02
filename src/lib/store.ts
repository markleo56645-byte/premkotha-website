import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { Pool } from "pg";
import type { Account, Db, PaymentRequest, Series, Settings, UserState } from "./types";
import { defaultSettings } from "./types";
import { ensureRealSeries, migrateToB2, newUserState, repairDeadSeedVideos, seedDb } from "./seed";

/**
 * Data-access layer (v2 — real persistence).
 *
 * - DATABASE_URL set  -> PostgreSQL (Render Postgres). Tables are created
 *   automatically on first run and seeded with the catalogue + settings.
 *   Accounts, guests, sessions, payments, series/episodes and settings all
 *   live in Postgres, so data survives redeploys/restarts.
 * - DATABASE_URL unset -> JSON file at data/db.json. LOCAL DEV ONLY:
 *   on Render's free tier the filesystem is ephemeral.
 *
 * The Android app (Kotlin) will call the same API routes, so account,
 * coin and VIP stay in sync between website and app.
 */
const DB_PATH = path.join(process.cwd(), "data", "db.json");
const usePg = () => !!process.env.DATABASE_URL;

/* ---------------- PostgreSQL ---------------- */

let pool: Pool | null = null;
let schemaReady: Promise<void> | null = null;

function getPool(): Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL!;
    pool = new Pool({
      connectionString: url,
      // SSL for Neon and for Render Postgres from outside its network;
      // Render-internal hostnames (same region) work without it.
      ssl:
        (/render\.com/.test(url) && !/\.internal/.test(url)) ||
        /neon\.tech/.test(url) ||
        /sslmode=require/.test(url)
          ? { rejectUnauthorized: false }
          : undefined,
      // Pool tuning: enough parallel queries for catalogue + unlocks
      // without exhausting free-tier connection limits (Neon pooled
      // endpoint). Override with DATABASE_POOL_MAX when scaling up.
      max: Number(process.env.DATABASE_POOL_MAX || 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      keepAlive: true,
    });
  }
  return pool;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS pk_series (
  id TEXT PRIMARY KEY,
  ord INTEGER NOT NULL DEFAULT 0,
  lang TEXT NOT NULL DEFAULT 'bn',
  published BOOLEAN NOT NULL DEFAULT true,
  data JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS pk_accounts (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  password_hash TEXT,
  google_sub TEXT UNIQUE,
  state JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pk_guests (
  id TEXT PRIMARY KEY,
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pk_sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS pk_payments (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  pack_id TEXT NOT NULL,
  method TEXT NOT NULL,
  phone TEXT NOT NULL,
  trx_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pk_settings (
  key TEXT PRIMARY KEY,
  data JSONB NOT NULL
);
-- Indexes for the queries big sites run constantly (catalogue order,
-- session lookup/expiry, payment approval lists, duplicate-TrxID check).
CREATE INDEX IF NOT EXISTS pk_series_pub_lang_ord ON pk_series (published, lang, ord);
CREATE INDEX IF NOT EXISTS pk_sessions_account ON pk_sessions (account_id);
CREATE INDEX IF NOT EXISTS pk_sessions_expires ON pk_sessions (expires_at);
CREATE INDEX IF NOT EXISTS pk_payments_owner ON pk_payments (owner_id);
CREATE INDEX IF NOT EXISTS pk_payments_status_created ON pk_payments (status, created_at);
CREATE INDEX IF NOT EXISTS pk_payments_trx ON pk_payments (trx_id);
CREATE INDEX IF NOT EXISTS pk_guests_updated ON pk_guests (updated_at);`;

async function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const client = await getPool().connect();
      try {
        await client.query("BEGIN");
        // Serialize first-run table creation across server processes.
        await client.query("SELECT pg_advisory_xact_lock(727272)");
        await client.query(SCHEMA_SQL);
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        schemaReady = null;
        throw e;
      } finally {
        client.release();
      }
    })();
  }
  await schemaReady;
}


/* ---------------- v9 normalization (backward compatible) ----------------
 * Existing Neon rows keep working: new fields live inside the same JSONB
 * blobs (series data, account/guest state, settings), so no DDL migration
 * is needed. normalizeDb fills defaults on read; the filled values persist
 * on the next write. */
const OLD_CHECKIN_DEFAULTS = [
  [5, 5, 10, 10, 15, 15, 30], // pre-v9 default
  [5, 10, 15, 20, 25, 30, 50], // v9 default
  [20, 40, 60, 80, 100, 150, 250], // v10-v45 ladder -> v46 total 300
];

export function normalizeSettings(raw: Partial<Settings> | undefined): Settings {
  const d = defaultSettings();
  const s: Settings = { ...d, ...(raw ?? {}) };
  // Raw marker before defaults fill it: absent on a pre-v46 DB row.
  const rawCoinRulesVersion = raw?.coinRulesVersion ?? 0;
  if (!Array.isArray(s.coinPacks) || !s.coinPacks.length) s.coinPacks = d.coinPacks;
  if (!Array.isArray(s.checkinRewards) || !s.checkinRewards.length) {
    s.checkinRewards = d.checkinRewards;
  } else if (
    OLD_CHECKIN_DEFAULTS.some(
      (old) =>
        s.checkinRewards.length === old.length &&
        s.checkinRewards.every((n, i) => n === old[i])
    )
  ) {
    // Untouched old default -> v46 streak ladder (10/20/30/40/50/60/90,
    // total 300). Admin-edited values (anything different) are kept.
    s.checkinRewards = d.checkinRewards;
  }
  if (typeof s.notificationCoinReward !== "number" || s.notificationCoinReward < 0) {
    s.notificationCoinReward = d.notificationCoinReward;
  }
  if (typeof s.adCoinReward !== "number") s.adCoinReward = d.adCoinReward;
  // v46/v47 coin rules (Mark, 2027-01-02), applied once via marker so
  // later admin edits are preserved: ad reward 5 -> 30 (v46) -> 25 (v47).
  // Check-in ladder migrates above only from an untouched old default.
  if (rawCoinRulesVersion < 47) {
    if (s.adCoinReward === 5 || s.adCoinReward === 30) s.adCoinReward = 25;
    s.coinRulesVersion = 47;
  }
  if (typeof s.appVersionCode !== "number" || s.appVersionCode < 0) s.appVersionCode = d.appVersionCode;
  s.appVersionName = s.appVersionName || d.appVersionName;
  s.appDownloadUrl = s.appDownloadUrl ?? "";
  s.bkashNumber = s.bkashNumber ?? "";
  s.nagadNumber = s.nagadNumber ?? "";
  // v23: Mark's Cloudinary (free, markleo56645@gmail.com) — fill only if empty,
  // admin-edited values are kept.
  if (!s.cloudinaryCloudName) s.cloudinaryCloudName = "yymgvryx";
  if (!s.cloudinaryUploadPreset) s.cloudinaryUploadPreset = "premkotha_unsigned";
  return s;
}

function normalizeState(st: UserState): UserState {
  if (typeof st.autoUnlock !== "boolean") st.autoUnlock = false;
  if (typeof st.notifCoinClaimed !== "boolean") st.notifCoinClaimed = false;
  if (typeof st.earnedCoins !== "number" || st.earnedCoins < 0) st.earnedCoins = 0;
  st.savedSeries = st.savedSeries ?? [];
  st.likedSeries = st.likedSeries ?? [];
  st.unlocked = st.unlocked ?? [];
  st.progress = st.progress ?? {};
  return st;
}

export function normalizeDb(db: Db): Db {
  repairDeadSeedVideos(db);
  // v46: episode price 10 -> 20 coins on the six live series, once.
  // Marker lives in settings; counters/accounts/payments untouched and
  // later admin coinCost edits are preserved (factories keep existing).
  const coinRulesPending = (db.settings?.coinRulesVersion ?? 0) < 46;
  ensureRealSeries(db);
  migrateToB2(db); // v52: Cloudinary URLs -> b2: keys (once, marker)
  if (coinRulesPending) {
    for (const x of db.series) {
      if (["drama2","drama4","drama5","drama6","drama8","drama11"].includes(x.id)) {
        x.coinCost = 20;
      }
    }
  }
  db.settings = normalizeSettings(db.settings);
  for (const x of db.series) {
    if (typeof x.viewCount !== "number" || x.viewCount < 0) x.viewCount = 0;
    if (!x.viewDays || typeof x.viewDays !== "object") x.viewDays = {};
  }
  for (const a of db.accounts) normalizeState(a.state);
  for (const st of Object.values(db.guests)) normalizeState(st);
  return db;
}

/** Dhaka date N days before today, YYYY-MM-DD. */
export function dhakaDateOffset(daysAgo: number): string {
  // Asia/Dhaka is UTC+6 year-round (no DST): arithmetic is exact and
  // far cheaper than constructing an Intl formatter per day bucket.
  const d = new Date(Date.now() + 6 * 3600 * 1000 - daysAgo * 24 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

/** Real views in the last `days` Dhaka days (today included). */
export function viewsInDays(series: Series, days: number): number {
  const buckets = series.viewDays ?? {};
  let total = 0;
  for (let i = 0; i < days; i++) total += buckets[dhakaDateOffset(i)] ?? 0;
  return total;
}

/** Count one real view (episode player opened) + prune old day buckets. */
export function recordView(series: Series): void {
  series.viewCount = (series.viewCount ?? 0) + 1;
  const buckets = (series.viewDays = series.viewDays ?? {});
  const today = todayDhaka();
  buckets[today] = (buckets[today] ?? 0) + 1;
  const cutoff = dhakaDateOffset(40);
  for (const day of Object.keys(buckets)) {
    if (day < cutoff) delete buckets[day];
  }
}

/* Last snapshot read/written by this process, so writeDbPg only upserts
 * rows that actually changed (a coin unlock no longer rewrites the whole
 * catalogue/accounts/guests tables). Single-process assumption already
 * held by the JSON store; the transaction keeps each write atomic. */
let lastSnapshot: Map<string, string> | null = null;

function snapshotOf(db: Db): Map<string, string> {
  const m = new Map<string, string>();
  db.series.forEach((x, i) => m.set(`series:${x.id}`, JSON.stringify([i, x])));
  db.accounts.forEach((x) => m.set(`account:${x.id}`, JSON.stringify(x)));
  Object.entries(db.guests).forEach(([id, st]) => m.set(`guest:${id}`, JSON.stringify(st)));
  db.sessions.forEach((x) => m.set(`session:${x.tokenHash}`, JSON.stringify(x)));
  db.payments.forEach((x) => m.set(`payment:${x.id}`, JSON.stringify(x)));
  m.set("settings:main", JSON.stringify(db.settings));
  return m;
}

async function readDbPg(): Promise<Db> {
  await ensureSchema();
  const p = getPool();
  const [series, accounts, guests, sessions, payments, settings] = await Promise.all([
    p.query("SELECT data FROM pk_series ORDER BY ord ASC"),
    p.query("SELECT id,email,name,password_hash,google_sub,state,created_at FROM pk_accounts"),
    p.query("SELECT id,state FROM pk_guests"),
    p.query("SELECT token_hash,account_id,expires_at FROM pk_sessions WHERE expires_at > now()"),
    p.query("SELECT id,owner_id,pack_id,method,phone,trx_id,status,created_at FROM pk_payments ORDER BY created_at ASC"),
    p.query("SELECT data FROM pk_settings WHERE key='main'"),
  ]);
  if (series.rows.length === 0) {
    const seeded = seedDb();
    await writeDbPg(seeded);
    return seeded;
  }
  const db: Db = normalizeDb({
    series: series.rows.map((r) => r.data as Series),
    settings: settings.rows[0]?.data ?? defaultSettings(),
    accounts: accounts.rows.map((r): Account => ({
      id: r.id, email: r.email, name: r.name,
      passwordHash: r.password_hash ?? undefined,
      googleSub: r.google_sub ?? undefined,
      createdAt: new Date(r.created_at).toISOString(),
      state: r.state as UserState,
    })),
    guests: Object.fromEntries(guests.rows.map((r) => [r.id, r.state as UserState])),
    sessions: sessions.rows.map((r) => ({
      tokenHash: r.token_hash, accountId: r.account_id,
      expiresAt: new Date(r.expires_at).toISOString(),
    })),
    payments: payments.rows.map((r): PaymentRequest => ({
      id: r.id, ownerId: r.owner_id, packId: r.pack_id, method: r.method,
      phone: r.phone, trxId: r.trx_id, status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
    })),
  });
  lastSnapshot = snapshotOf(db);
  return db;
}

async function writeDbPg(db: Db): Promise<void> {
  await ensureSchema();
  const prev = lastSnapshot;
  const next = snapshotOf(db);
  const changed = (key: string) => !prev || prev.get(key) !== next.get(key);
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    // Series (catalogue incl. episodes as JSONB) — changed rows only
    await client.query("DELETE FROM pk_series WHERE id <> ALL($1::text[])",
      [db.series.map((x) => x.id)]);
    for (let i = 0; i < db.series.length; i++) {
      const x = db.series[i];
      if (!changed(`series:${x.id}`)) continue;
      await client.query(
        `INSERT INTO pk_series (id,ord,lang,published,data) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (id) DO UPDATE SET ord=$2,lang=$3,published=$4,data=$5`,
        [x.id, i, x.lang, x.published, JSON.stringify(x)]);
    }
    // Accounts — changed rows only
    await client.query("DELETE FROM pk_accounts WHERE id <> ALL($1::text[])",
      [db.accounts.map((a) => a.id)]);
    for (const a of db.accounts) {
      if (!changed(`account:${a.id}`)) continue;
      await client.query(
        `INSERT INTO pk_accounts (id,email,name,password_hash,google_sub,state,created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET email=$2,name=$3,password_hash=$4,google_sub=$5,state=$6`,
        [a.id, a.email, a.name, a.passwordHash ?? null, a.googleSub ?? null,
         JSON.stringify(a.state), a.createdAt]);
    }
    // Guests — changed rows only
    const guestIds = Object.keys(db.guests);
    await client.query("DELETE FROM pk_guests WHERE id <> ALL($1::text[])", [guestIds]);
    for (const [id, state] of Object.entries(db.guests)) {
      if (!changed(`guest:${id}`)) continue;
      await client.query(
        `INSERT INTO pk_guests (id,state,updated_at) VALUES ($1,$2,now())
         ON CONFLICT (id) DO UPDATE SET state=$2,updated_at=now()`,
        [id, JSON.stringify(state)]);
    }
    // Sessions — changed rows only
    await client.query("DELETE FROM pk_sessions WHERE token_hash <> ALL($1::text[])",
      [db.sessions.map((x) => x.tokenHash)]);
    for (const x of db.sessions) {
      if (!changed(`session:${x.tokenHash}`)) continue;
      await client.query(
        `INSERT INTO pk_sessions (token_hash,account_id,expires_at) VALUES ($1,$2,$3)
         ON CONFLICT (token_hash) DO UPDATE SET account_id=$2,expires_at=$3`,
        [x.tokenHash, x.accountId, x.expiresAt]);
    }
    // Payments — changed rows only
    await client.query("DELETE FROM pk_payments WHERE id <> ALL($1::text[])",
      [db.payments.map((x) => x.id)]);
    for (const x of db.payments) {
      if (!changed(`payment:${x.id}`)) continue;
      await client.query(
        `INSERT INTO pk_payments (id,owner_id,pack_id,method,phone,trx_id,status,created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET status=$7`,
        [x.id, x.ownerId, x.packId, x.method, x.phone, x.trxId, x.status, x.createdAt]);
    }
    // Settings — only when changed
    if (changed("settings:main")) {
      await client.query(
        `INSERT INTO pk_settings (key,data) VALUES ('main',$1)
         ON CONFLICT (key) DO UPDATE SET data=$1`,
        [JSON.stringify(db.settings)]);
    }
    await client.query("COMMIT");
    lastSnapshot = next;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    lastSnapshot = null; // force full rewrite next time
    throw e;
  } finally {
    client.release();
  }
}

/* ---------------- JSON fallback (local dev only) ---------------- */

let cache: Db | null = null;

function migrate(raw: unknown): Db {
  const d = raw as Partial<Db> & { user?: UserState };
  if (d && Array.isArray(d.series) && d.settings && Array.isArray(d.accounts)) {
    return normalizeDb(d as Db);
  }
  // v1 shape -> v2 (keep catalogue + payments, add settings/accounts)
  const seeded = seedDb();
  if (d && Array.isArray(d.series) && d.series.length) {
    seeded.series = d.series.map((s) => ({
      ...s, posterUrl: s.posterUrl ?? `/posters/${s.id}.jpg`,
    }));
  }
  if (d && Array.isArray(d.payments)) {
    seeded.payments = d.payments.map((x) => ({ ...x, ownerId: x.ownerId ?? "guest:legacy" }));
  }
  return normalizeDb(seeded);
}

async function readDbJson(): Promise<Db> {
  if (cache) return cache;
  try {
    cache = migrate(JSON.parse(await fs.readFile(DB_PATH, "utf8")));
  } catch {
    cache = seedDb();
    await writeDbJson(cache);
  }
  return cache;
}

async function writeDbJson(db: Db): Promise<void> {
  cache = db;
  try {
    await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
    await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
  } catch {
    // Read-only filesystem: keep serving from memory cache.
  }
}

/* v36: short-lived read cache. Every API call used to re-read ALL
 * tables (series+accounts+guests+sessions+payments) from Neon — the
 * main server load. Now reads within 4s share one snapshot (cloned per
 * caller so mutations never leak), concurrent reads share one query
 * round, and every write refreshes the snapshot immediately, so coin/
 * VIP/unlock/admin changes are never stale through this process. */
let pgCache: { db: Db; at: number } | null = null;
let pgInFlight: Promise<Db> | null = null;
const PG_CACHE_MS = 4000;

export async function readDb(): Promise<Db> {
  if (!usePg()) return readDbJson();
  if (pgCache && Date.now() - pgCache.at < PG_CACHE_MS) {
    return structuredClone(pgCache.db);
  }
  if (!pgInFlight) {
    pgInFlight = readDbPg()
      .then((db) => { pgCache = { db, at: Date.now() }; return db; })
      .finally(() => { pgInFlight = null; });
  }
  return structuredClone(await pgInFlight);
}

export async function writeDb(db: Db): Promise<void> {
  if (!usePg()) return writeDbJson(db);
  try {
    await writeDbPg(db);
    pgCache = { db: structuredClone(db), at: Date.now() };
  } catch (e) {
    pgCache = null;
    throw e;
  }
}

export function dbMode(): "postgres" | "json" {
  return usePg() ? "postgres" : "json";
}

/** Lightweight DB ping for /api/health. */
export async function pingDb(): Promise<void> {
  if (!usePg()) return;
  await ensureSchema();
  await getPool().query("SELECT 1");
}

/* ---------------- Viewer / actor ---------------- */

export interface Actor {
  kind: "account" | "guest";
  /** account id, or guest id */
  id: string;
  ownerId: string; // for payments: account id or "guest:<id>"
  state: UserState;
  account?: Account;
  /** Set-Cookie header value the route must send, if a new guest was created. */
  setCookie?: string;
}

export function parseCookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) {
      const raw = part.slice(i + 1).trim();
      try { out[part.slice(0, i).trim()] = decodeURIComponent(raw); }
      catch { out[part.slice(0, i).trim()] = raw; } // malformed cookie must not 500
    }
  }
  return out;
}

export function cookieHeader(name: string, value: string, maxAgeSec: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

export const SESSION_COOKIE = "pk_session";
export const GUEST_COOKIE = "pk_guest";
export const SESSION_DAYS = 60;

export function tokenHash(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/** Resolve the current viewer: logged-in account, else persistent guest. */
export function resolveActor(db: Db, req: Request): Actor {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (token) {
    const session = db.sessions.find(
      (s) => s.tokenHash === tokenHash(token) && new Date(s.expiresAt) > new Date());
    const account = session && db.accounts.find((a) => a.id === session.accountId);
    if (account) {
      return { kind: "account", id: account.id, ownerId: account.id, state: account.state, account };
    }
  }
  let guestId = cookies[GUEST_COOKIE];
  let setCookie: string | undefined;
  if (!guestId || !/^[a-zA-Z0-9-]{8,64}$/.test(guestId)) {
    guestId = crypto.randomUUID();
    setCookie = cookieHeader(GUEST_COOKIE, guestId, 365 * 24 * 3600);
  }
  if (!db.guests[guestId]) db.guests[guestId] = newUserState();
  return {
    kind: "guest", id: guestId, ownerId: `guest:${guestId}`,
    state: db.guests[guestId], setCookie,
  };
}

/** Create a session for an account; returns the Set-Cookie header value. */
export function startSession(db: Db, accountId: string): string {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  db.sessions = db.sessions.filter((s) => new Date(s.expiresAt) > new Date());
  db.sessions.push({ tokenHash: tokenHash(token), accountId, expiresAt: expires.toISOString() });
  return cookieHeader(SESSION_COOKIE, token, SESSION_DAYS * 24 * 3600);
}

export function endSession(db: Db, req: Request): string {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash(token));
  return cookieHeader(SESSION_COOKIE, "", 0);
}

/** Public viewer shape sent to the client (never includes password hash). */
export function publicUser(actor: Actor) {
  return {
    ...actor.state,
    loggedIn: actor.kind === "account",
    email: actor.account?.email ?? null,
    name: actor.account?.name ?? actor.state.name,
  };
}

/* ---------------- Passwords ---------------- */

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored?: string): boolean {
  if (!stored) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

/* ---------------- Rules ---------------- */

export function isVipActive(state: UserState): boolean {
  return !!state.vipUntil && new Date(state.vipUntil) > new Date();
}

export function episodeKey(seriesId: string, episode: number): string {
  return `${seriesId}:${episode}`;
}

/** Server-side unlock check — the browser is never trusted for this. */
export function canWatch(db: Db, state: UserState, seriesId: string, episode: number): boolean {
  const series = db.series.find((x) => x.id === seriesId);
  if (!series || !series.published) return false;
  if (episode <= series.freeEpisodes) return true;
  if (isVipActive(state)) return true;
  return state.unlocked.includes(episodeKey(seriesId, episode));
}

/** Admin password: env var in production; local default only for dev. */
export function adminPassword(): string {
  return process.env.ADMIN_PASSWORD ||
    (process.env.NODE_ENV === "production" ? "" : "premkotha-admin");
}
export function checkAdminPassword(given: string): boolean {
  const expected = adminPassword();
  if (!expected || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export function checkAdmin(req: Request): boolean {
  return checkAdminPassword(req.headers.get("x-admin-password") ?? "");
}

/** Today's date in Bangladesh (viewers' timezone), YYYY-MM-DD. */
export function todayDhaka(): string {
  return dhakaDateOffset(0);
}

export function googleEnabled(): boolean {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}
