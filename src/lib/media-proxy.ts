import crypto from "crypto";
import { B2_KEY_RE, storedB2Key } from "./b2";

/**
 * Same-site media proxy URLs (v54, 2027-01-02).
 *
 * B2 free tier caps Class B (download) transactions at 2,500/day and
 * PremKotha hit it (2,865), so every presigned viewer URL started
 * returning 403 until the daily reset; raising the cap needs a credit
 * card. Viewers now get same-site /api/media/<key>?exp=&sig= URLs and
 * the server fetches each file from B2 once, caches it on local disk
 * (/tmp/premkotha-cache) and serves repeat plays/seeks from cache —
 * one B2 transaction per file per server instance instead of one per
 * viewer request.
 *
 * Signature: HMAC-SHA256 over "<key>.<exp>" keyed with the existing
 * B2_APPLICATION_KEY env (no new env var). Expiry 6h, rounded up to
 * the next hour so URLs stay stable within the hour (browser/SW
 * poster cache hits). Locked episode URLs are still withheld.
 */

const TTL_SEC = 6 * 3600;

function secret(): string {
  return process.env.B2_APPLICATION_KEY || "";
}

export function mediaSig(key: string, exp: number): string {
  return crypto.createHmac("sha256", secret()).update(`${key}.${exp}`).digest("hex");
}

/** Signed same-site proxy URL for a B2 key, "" when env/key invalid. */
export function mediaProxyUrl(key: string): string {
  if (!secret() || !process.env.B2_KEY_ID || !B2_KEY_RE.test(key)) return "";
  const exp = Math.ceil((Date.now() / 1000 + TTL_SEC) / 3600) * 3600;
  return `/api/media/${key}?exp=${exp}&sig=${mediaSig(key, exp)}`;
}

/** Viewer URL for a stored episode/poster value via the proxy.
 *  Returns null when the value is not a B2 key (caller falls back). */
export function resolveProxyUrl(raw: string): string | null {
  const key = storedB2Key(raw);
  if (!key) return null;
  return mediaProxyUrl(key);
}

export function verifyMediaSig(key: string, expRaw: string | null, sig: string | null): boolean {
  if (!secret() || !B2_KEY_RE.test(key) || !expRaw || !sig) return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const expected = Buffer.from(mediaSig(key, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}
