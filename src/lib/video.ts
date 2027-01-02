import crypto from "crypto";
import { resolveProxyUrl } from "./media-proxy";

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

/** Resolve a stored episode URL into the URL sent to the viewer. */
export function resolveVideoUrl(raw: string): string {
  if (!raw) return "";
  // v54: B2 keys -> same-site signed media-proxy URL (disk cache;
  // B2 free download cap). Locked URLs still withheld by callers.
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

/** Poster URL for viewers: B2 keys -> media-proxy URL, data:/external as-is. */
export function resolvePosterUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const b2 = resolveProxyUrl(raw);
  return b2 !== null ? (b2 || undefined) : raw;
}
