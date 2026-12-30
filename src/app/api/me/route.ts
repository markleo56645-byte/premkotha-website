import { NextResponse } from "next/server";
import { readDb, writeDb, resolveActor, isVipActive, publicUser } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Current viewer state + save/like/progress actions (account or guest). */
export async function GET(req: Request) {
  const db = await readDb();
  const actor = resolveActor(db, req);
  if (actor.setCookie) await writeDb(db);
  const res = NextResponse.json({ user: publicUser(actor), vip: isVipActive(actor.state) });
  if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
  return res;
}

export async function POST(req: Request) {
  const db = await readDb();
  const actor = resolveActor(db, req);
  const { action, seriesId, episode } = (await req.json().catch(() => ({}))) as {
    action?: string; seriesId?: string; episode?: number;
  };
  const st = actor.state;
  if (action === "toggleSave" && seriesId) {
    st.savedSeries = st.savedSeries.includes(seriesId)
      ? st.savedSeries.filter((x) => x !== seriesId)
      : [...st.savedSeries, seriesId];
  } else if (action === "toggleLike" && seriesId) {
    st.likedSeries = st.likedSeries.includes(seriesId)
      ? st.likedSeries.filter((x) => x !== seriesId)
      : [...st.likedSeries, seriesId];
  } else if (action === "progress" && seriesId && episode) {
    st.progress[seriesId] = episode;
  } else {
    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }
  await writeDb(db);
  const res = NextResponse.json({ user: publicUser(actor), vip: isVipActive(st) });
  if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
  return res;
}
