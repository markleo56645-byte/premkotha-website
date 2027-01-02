import crypto from "crypto";

/**
 * Backblaze B2 private-bucket storage (v52, 2027-01-02).
 *
 * Cloudinary disabled the account (prohibited-content flag), so all
 * episodes/posters moved to Mark's private B2 bucket "premkotha-media"
 * (public bucket needs a $1 card payment; Mark has no international
 * card). Stored episode/poster values are B2 keys with a "b2:" prefix,
 * e.g. "b2:premkotha/drama19/ep001.mp4". The server hands viewers a
 * short-lived S3 SigV4 presigned GET URL (Range/seek works on
 * presigned GET). Locked episode URLs are still withheld entirely.
 *
 * Render env (Mark sets these; never in code/chat):
 *   B2_KEY_ID, B2_APPLICATION_KEY  (application key, bucket-scoped)
 *   B2_BUCKET    (default premkotha-media)
 *   B2_ENDPOINT  (default s3.us-east-005.backblazeb2.com)
 *   B2_REGION    (default: derived from endpoint, us-east-005)
 *   B2_SIGNED_TTL seconds for viewer URLs (default 21600 = 6h)
 */

export function b2Configured(): boolean {
  return Boolean(process.env.B2_KEY_ID && process.env.B2_APPLICATION_KEY);
}
function bucket(): string {
  return process.env.B2_BUCKET || "premkotha-media";
}
function endpoint(): string {
  return (process.env.B2_ENDPOINT || "s3.us-east-005.backblazeb2.com")
    .replace(/^https?:\/\//, "").replace(/\/+$/, "");
}
function region(): string {
  if (process.env.B2_REGION) return process.env.B2_REGION;
  const m = endpoint().match(/^s3\.([^.]+)\.backblazeb2\.com$/);
  return m ? m[1] : "us-east-005";
}

const enc = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const hmac = (key: Buffer | string, s: string) =>
  crypto.createHmac("sha256", key).update(s).digest();

/** S3 SigV4 presigned URL (path-style) for GET/PUT/HEAD on one key. */
export function b2Presign(method: "GET" | "PUT" | "HEAD", key: string, ttlSec: number): string {
  const keyId = process.env.B2_KEY_ID || "";
  const secret = process.env.B2_APPLICATION_KEY || "";
  if (!keyId || !secret) return "";
  const host = endpoint();
  const reg = region();
  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${reg}/s3/aws4_request`;
  const canonicalUri = "/" + [bucket(), ...key.split("/")].map(enc).join("/");
  const params: [string, string][] = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${keyId}/${scope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(Math.min(Math.max(ttlSec, 60), 604800))],
    ["X-Amz-SignedHeaders", "host"],
  ];
  const canonicalQuery = params
    .map(([k, v]) => `${enc(k)}=${enc(v)}`).sort().join("&");
  const canonicalRequest = [
    method, canonicalUri, canonicalQuery,
    `host:${host}\n`, "host", "UNSIGNED-PAYLOAD",
  ].join("\n");
  const stringToSign = [
    "AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest),
  ].join("\n");
  const kDate = hmac("AWS4" + secret, dateStamp);
  const kRegion = hmac(kDate, reg);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning)
    .update(stringToSign).digest("hex");
  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export const B2_KEY_RE = /^premkotha\/drama\d+\/(?:ep\d{3}\.mp4|poster-v\d+\.jpg)$/;

/** Extract the B2 key from a stored value: "b2:<key>" or a legacy
 *  Cloudinary URL (…/upload/(v<digits>/)?premkotha/…). Else null. */
export function storedB2Key(raw: string): string | null {
  if (!raw) return null;
  if (raw.startsWith("b2:")) return raw.slice(3);
  const m = raw.match(/res\.cloudinary\.com\/[^/]+\/(?:video|image)\/upload\/(?:v\d+\/)?(premkotha\/[^\s"']+)$/);
  return m ? m[1] : null;
}

/** Rewrite a stored legacy Cloudinary URL to "b2:<key>"; other values
 *  (data:, external URLs, already b2:) pass through unchanged. */
export function toB2Stored(raw: string): string {
  if (!raw || raw.startsWith("b2:")) return raw;
  const key = storedB2Key(raw);
  return key ? `b2:${key}` : raw;
}

/** Viewer URL for a stored episode/poster value. B2 keys become
 *  presigned GET URLs; anything else returns null (caller falls back
 *  to the legacy resolver). Empty string when B2 env is not set yet,
 *  so no unsigned/guessable URL ever leaks. */
export function resolveB2Url(raw: string): string | null {
  const key = storedB2Key(raw);
  if (!key) return null;
  const ttl = Number(process.env.B2_SIGNED_TTL || 21600);
  return b2Presign("GET", key, Number.isFinite(ttl) && ttl > 0 ? ttl : 21600);
}

/** Server-side existence check via presigned HEAD (migration resume). */
export async function b2Exists(key: string): Promise<boolean | null> {
  const url = b2Presign("HEAD", key, 300);
  if (!url) return null;
  try {
    const res = await fetch(url, { method: "HEAD", cache: "no-store" });
    if (res.status === 200) return true;
    if (res.status === 404) return false;
    return null;
  } catch {
    return null;
  }
}
