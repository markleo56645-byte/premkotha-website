import { NextResponse } from "next/server";
import { checkAdmin } from "@/lib/store";
import { b2Configured, b2Presign } from "@/lib/b2";

export const dynamic = "force-dynamic";

/**
 * Admin Upload Video (v52): presigned B2 PUT for one episode file.
 * Auth: x-admin-password (same as other admin APIs). The browser PUTs
 * the file straight to B2, then saves "b2:<key>" via the existing
 * admin series API. Keys are confined to premkotha/<seriesId>/.
 * Body: { seriesId, episode } -> { key, putUrl, storedUrl }
 */
export async function POST(req: Request) {
  if (!checkAdmin(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!b2Configured()) {
    return NextResponse.json(
      { error: "B2 is not configured yet: set B2_KEY_ID and B2_APPLICATION_KEY in Render env." },
      { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  const seriesId = String(body.seriesId || "").trim();
  const episode = Number(body.episode);
  if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(seriesId) ||
      !Number.isInteger(episode) || episode < 1 || episode > 999) {
    return NextResponse.json({ error: "seriesId and episode (1-999) required" }, { status: 400 });
  }
  const key = `premkotha/${seriesId}/ep${String(episode).padStart(3, "0")}.mp4`;
  return NextResponse.json({
    ok: true, key, storedUrl: `b2:${key}`,
    putUrl: b2Presign("PUT", key, 3600),
  });
}
