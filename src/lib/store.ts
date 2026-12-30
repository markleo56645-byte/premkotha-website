import { promises as fs } from "fs";
import path from "path";
import type { Db } from "./types";
import { seedDb } from "./seed";

/**
 * Data-access layer.
 *
 * v1 (demo): JSON file store at data/db.json (seeded on first run).
 *   - Works with zero setup locally and on Render's free tier.
 *   - NOTE: on Render free tier the filesystem is ephemeral, so admin
 *     changes reset on redeploy/restart. That is fine for testing only.
 *
 * Production (next step): PostgreSQL via DATABASE_URL.
 *   - Schema is ready in db/schema.sql.
 *   - Replace readDb/writeDb below with queries (e.g. `pg` or Prisma)
 *     keeping the same function signatures — API routes do not change.
 *   - The Android app (Kotlin) will call the same API routes, so account,
 *     coin and VIP stay in sync between website and app.
 */
const DB_PATH = path.join(process.cwd(), "data", "db.json");

let cache: Db | null = null;

export async function readDb(): Promise<Db> {
  if (cache) return cache;
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    cache = JSON.parse(raw) as Db;
  } catch {
    cache = seedDb();
    await writeDb(cache);
  }
  return cache;
}

export async function writeDb(db: Db): Promise<void> {
  cache = db;
  try {
    await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
    await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf8");
  } catch {
    // Read-only filesystem: keep serving from memory cache.
  }
}

export function isVipActive(db: Db): boolean {
  return !!db.user.vipUntil && new Date(db.user.vipUntil) > new Date();
}

export function episodeKey(seriesId: string, episode: number): string {
  return `${seriesId}:${episode}`;
}

/** Server-side unlock check — the browser is never trusted for this. */
export function canWatch(db: Db, seriesId: string, episode: number): boolean {
  const series = db.series.find((x) => x.id === seriesId);
  if (!series || !series.published) return false;
  if (episode <= series.freeEpisodes) return true;
  if (isVipActive(db)) return true;
  return db.user.unlocked.includes(episodeKey(seriesId, episode));
}

export function checkAdmin(req: Request): boolean {
  const expected = process.env.ADMIN_PASSWORD || "premkotha-admin";
  return req.headers.get("x-admin-password") === expected;
}
