import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { Pool } from "pg";
import type { Account, Db, PaymentRequest, Series, UserState } from "./types";
import { defaultSettings } from "./types";
import { newUserState, seedDb } from "./seed";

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
      // Render Postgres requires SSL from outside its network; the internal
      // connection string (same region) works without it. Enable SSL when
      // the host is not a Render-internal hostname.
      ssl: /render\.com/.test(url) && !/\.internal/.test(url)
        ? { rejectUnauthorized: false }
        : undefined,
      max: 5,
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
);`;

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
  return {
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
  };
}

async function writeDbPg(db: Db): Promise<void> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    // Series (catalogue incl. episodes as JSONB)
    await client.query("DELETE FROM pk_series WHERE id <> ALL($1::text[])",
      [db.series.map((s) => s.id)]);
    for (let i = 0; i < db.series.length; i++) {
      const s = db.series[i];
      await client.query(
        `INSERT INTO pk_series (id,ord,lang,published,data) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (id) DO UPDATE SET ord=$2,lang=$3,published=$4,data=$5`,
        [s.id, i, s.lang, s.published, JSON.stringify(s)]);
    }
    // Accounts
    await client.query("DELETE FROM pk_accounts WHERE id <> ALL($1::text[])",
      [db.accounts.map((a) => a.id)]);
    for (const a of db.accounts) {
      await client.query(
        `INSERT INTO pk_accounts (id,email,name,password_hash,google_sub,state,created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET email=$2,name=$3,password_hash=$4,google_sub=$5,state=$6`,
        [a.id, a.email, a.name, a.passwordHash ?? null, a.googleSub ?? null,
         JSON.stringify(a.state), a.createdAt]);
    }
    // Guests
    const guestIds = Object.keys(db.guests);
    await client.query("DELETE FROM pk_guests WHERE id <> ALL($1::text[])", [guestIds]);
    for (const [id, state] of Object.entries(db.guests)) {
      await client.query(
        `INSERT INTO pk_guests (id,state,updated_at) VALUES ($1,$2,now())
         ON CONFLICT (id) DO UPDATE SET state=$2,updated_at=now()`,
        [id, JSON.stringify(state)]);
    }
    // Sessions
    await client.query("DELETE FROM pk_sessions WHERE token_hash <> ALL($1::text[])",
      [db.sessions.map((s) => s.tokenHash)]);
    for (const s of db.sessions) {
      await client.query(
        `INSERT INTO pk_sessions (token_hash,account_id,expires_at) VALUES ($1,$2,$3)
         ON CONFLICT (token_hash) DO UPDATE SET account_id=$2,expires_at=$3`,
        [s.tokenHash, s.accountId, s.expiresAt]);
    }
    // Payments
    await client.query("DELETE FROM pk_payments WHERE id <> ALL($1::text[])",
      [db.payments.map((x) => x.id)]);
    for (const x of db.payments) {
      await client.query(
        `INSERT INTO pk_payments (id,owner_id,pack_id,method,phone,trx_id,status,created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET status=$7`,
        [x.id, x.ownerId, x.packId, x.method, x.phone, x.trxId, x.status, x.createdAt]);
    }
    // Settings
    await client.query(
      `INSERT INTO pk_settings (key,data) VALUES ('main',$1)
       ON CONFLICT (key) DO UPDATE SET data=$1`,
      [JSON.stringify(db.settings)]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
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
    return d as Db;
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
  return seeded;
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

export async function readDb(): Promise<Db> {
  return usePg() ? readDbPg() : readDbJson();
}

export async function writeDb(db: Db): Promise<void> {
  return usePg() ? writeDbPg(db) : writeDbJson(db);
}

export function dbMode(): "postgres" | "json" {
  return usePg() ? "postgres" : "json";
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
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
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

export function checkAdmin(req: Request): boolean {
  const expected = process.env.ADMIN_PASSWORD || "premkotha-admin";
  const given = req.headers.get("x-admin-password") ?? "";
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function googleEnabled(): boolean {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}
