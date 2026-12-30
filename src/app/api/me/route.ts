import { NextResponse } from "next/server";
import { readDb, writeDb, isVipActive } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Sample-user state + small actions (save/like/progress).
 *  Real accounts (phone/Google login) replace the sample user later. */
export async function GET() {
  const db = await readDb();
  return NextResponse.json({ user: db.user, vip: isVipActive(db) });
}

export async function POST(req: Request) {
  const db = await readDb();
  const body = await req.json().catch(() => ({}));
  const { action, seriesId, episode } = body as {
    action?: string; seriesId?: string; episode?: number;
  };
  if (action === "toggleSave" && seriesId) {
    db.user.savedSeries = db.user.savedSeries.includes(seriesId)
      ? db.user.savedSeries.filter((x) => x !== seriesId)
      : [...db.user.savedSeries, seriesId];
  } else if (action === "toggleLike" && seriesId) {
    db.user.likedSeries = db.user.likedSeries.includes(seriesId)
      ? db.user.likedSeries.filter((x) => x !== seriesId)
      : [...db.user.likedSeries, seriesId];
  } else if (action === "progress" && seriesId && episode) {
    db.user.progress[seriesId] = episode;
  } else {
    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }
  await writeDb(db);
  return NextResponse.json({ user: db.user, vip: isVipActive(db) });
}
