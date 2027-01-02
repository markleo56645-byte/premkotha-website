import crypto from "crypto";
import { NextResponse } from "next/server";
import { B2_KEY_RE, b2Configured, b2Exists, b2Presign } from "@/lib/b2";

export const dynamic = "force-dynamic";

/**
 * TEMPORARY migration endpoint (v52): presigned B2 PUT URLs so the
 * 960 episodes + 10 posters can be uploaded from Mark's local copies
 * without the B2 secret ever leaving Render env.
 * Auth: header x-migration-token == env MIGRATION_TOKEN (timing-safe).
 * Body: { keys: ["premkotha/drama19/ep001.mp4", ...] } (max 100).
 * Returns per key: { key, exists, putUrl } — exists via server HEAD
 * (true/false, null if B2 unreachable) so uploads can skip done files.
 * REMOVE this route + MIGRATION_TOKEN env after migration completes.
 */
function tokenOk(given: string): boolean {
  const expected = process.env.MIGRATION_TOKEN || "";
  if (!expected || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!tokenOk(req.headers.get("x-migration-token") ?? "")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!b2Configured()) {
    return NextResponse.json({ error: "b2_not_configured" }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  const keys: string[] = Array.isArray(body.keys) ? body.keys.map(String) : [];
  if (!keys.length || keys.length > 100) {
    return NextResponse.json({ error: "keys: 1-100 required" }, { status: 400 });
  }
  const bad = keys.filter((k) => !B2_KEY_RE.test(k));
  if (bad.length) {
    return NextResponse.json({ error: "invalid keys", bad }, { status: 400 });
  }
  const results = await Promise.all(keys.map(async (key) => ({
    key,
    exists: await b2Exists(key),
    putUrl: b2Presign("PUT", key, 3600),
  })));
  return NextResponse.json({ ok: true, results });
}
