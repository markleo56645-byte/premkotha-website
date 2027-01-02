import crypto from "crypto";
import { resolveProxyUrl } from "./media-proxy";
import { B2_KEY_RE, storedB2Key } from "./b2";

/**
 * ImageKit public delivery (v55, 2027-01-02).
 *
 * Posters and FREE episodes (first 5 per series) are served from
 * ImageKit's CDN (external origin = the same B2 bucket), so the
 * most-watched files never touch the B2 Class B cap or the Render
 * proxy. Locked episodes are still withheld entirely, and
 * coin/VIP-unlocked episodes keep the v54 signed media-proxy URL —
 * only files that are free for everyone get a public ImageKit URL.
 * ?v=57 busts any negative cache from before the origin was live.
 */
const IMAGEKIT_BASE = "https://ik.imagekit.io/soooc9gvb";

/**
 * Gcore signed delivery for coin/VIP-unlocked episodes (v56).
 * Origin is the same private B2 bucket; Gcore caches at the edge
 * (1TB/mo free) so unlocked plays don't hit the B2 Class B cap or
 * the Render proxy. Secure-token URL:
 *   https://<domain>/premkotha/dramaN/epNNN.mp4?md5=<token>&expires=<exp>
 *   token = base64url(md5(`${expires}${path} ${secret}`)) no padding
 * Expiry 6h rounded up to next hour (stable within the hour, like
 * media-proxy). Env GCORE_CDN_DOMAIN + GCORE_TOKEN_KEY; when either
 * is missing, fall back to the v54 media proxy.
 */
function gcoreSignedUrl(raw: string): string | null {
  const domain = (process.env.GCORE_CDN_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const secret = process.env.GCORE_TOKEN_KEY || "";
  if (!domain || !secret) return null;
  const key = storedB2Key(raw);
  if (!key || !B2_KEY_RE.test(key)) return null;
  const path = `/${key}`;
  const expires = Math.ceil((Date.now() / 1000 + 6 * 3600) / 3600) * 3600;
  const token = crypto.createHash("md5").update(`${expires}${path} ${secret}`).digest("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `https://${domain}${path}?md5=${token}&expires=${expires}`;
}

/** Public ImageKit URL for a stored B2 key, or null when not a B2 key. */
function imageKitUrl(raw: string): string | null {
  const key = storedB2Key(raw);
  if (!key || !B2_KEY_RE.test(key)) return null;
  return `${IMAGEKIT_BASE}/${key}?v=57`;
}

/**
 * Video CDN readiness (v3).
 *
 * Episode URLs stored in the database can be either:
 *  - full URLs (https://…/ep1.m3u8) — returned unchanged, or
 *  - relative paths (b1/ep-01.m3u8) — joined onto the CDN base from
 *    VIDEO_CDN_BASE (server) or NEXT_PUBLIC_VIDEO_CDN_BASE.
 *
 * So moving videos to Cloudflare R2 / BunnyCDN later is only: upload the
 * files, set VIDEO_CDN_BASE in Render, done — no code or DB rewrite.
 *
 * Optional signed URLs for locked/VIP episodes (BunnyCDN token auth):
 * set VIDEO_CDN_SIGNING_KEY (the pull-zone token key) and every CDN URL
 * handed to a viewer gets ?token=…&expires=… with a short life
 * (VIDEO_SIGNED_TTL seconds, default 2h). Locked episode URLs are still
 * withheld entirely until unlock — signing only stops link sharing.
 * Note: HLS segment files (.ts) need the CDN's directory-token / signed
 * cookie option enabled so segments inherit the playlist's token.
 */
function cdnBase(): string {
  return (
    process.env.VIDEO_CDN_BASE ||
    process.env.NEXT_PUBLIC_VIDEO_CDN_BASE ||
    ""
  ).replace(/\/+$/, "");
}

function signBunny(url: URL): string {
  const key = process.env.VIDEO_CDN_SIGNING_KEY;
  if (!key) return url.toString();
  const ttl = Number(process.env.VIDEO_SIGNED_TTL || 7200);
  const expires = Math.floor(Date.now() / 1000) + ttl;
  // BunnyCDN token: base64url(md5(securityKey + path + expires))
  const hash = crypto
    .createHash("md5")
    .update(key + url.pathname + expires)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  url.searchParams.set("token", hash);
  url.searchParams.set("expires", String(expires));
  return url.toString();
}

/** Resolve a stored episode URL into the URL sent to the viewer.
 *  free=true (episode within the series' free count) -> public
 *  ImageKit URL; otherwise (coin/VIP unlock) -> Gcore signed URL
 *  when configured, else v54 media proxy. */
export function resolveVideoUrl(raw: string, free = false): string {
  if (!raw) return "";
  if (free) {
    const ik = imageKitUrl(raw);
    if (ik) return ik;
  }
  // v56: unlocked B2 keys -> Gcore signed CDN URL when env present.
  const gcore = gcoreSignedUrl(raw);
  if (gcore) return gcore;
  // v54 fallback: B2 keys -> same-site signed media-proxy URL.
  const b2 = resolveProxyUrl(raw);
  if (b2 !== null) return b2;
  const base = cdnBase();
  let absolute: string;
  if (/^https?:\/\//i.test(raw) || raw.startsWith("data:")) {
    absolute = raw;
  } else if (base) {
    absolute = `${base}/${raw.replace(/^\/+/, "")}`;
  } else {
    return raw; // relative path, no CDN configured yet
  }
  // Only sign URLs that live on our own CDN base.
  if (base && absolute.startsWith(base + "/")) {
    try {
      return signBunny(new URL(absolute));
    } catch {
      return absolute;
    }
  }
  return absolute;
}

/** CDN origin for <link rel="preconnect">, or "" when not configured. */
export function videoCdnOrigin(): string {
  const base = cdnBase();
  try {
    return base ? new URL(base).origin : "";
  } catch {
    return "";
  }
}

/** Poster URL for viewers: B2 keys -> public ImageKit URL (v55),
 *  data:/external as-is. */
export function resolvePosterUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const ik = imageKitUrl(raw);
  if (ik) return ik;
  const b2 = resolveProxyUrl(raw);
  return b2 !== null ? (b2 || undefined) : raw;
}
