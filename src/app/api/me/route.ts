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
  const { action, seriesId, episode, value } = (await req.json().catch(() => ({}))) as {
    action?: string; seriesId?: string; episode?: number; value?: boolean;
  };
  const st = actor.state;
  // "autoUnlock" is the Android v2 app's name for the same action.
  if (action === "setAutoUnlock" || action === "autoUnlock") {
    st.autoUnlock = value === true;
    await writeDb(db);
    const res = NextResponse.json({ user: publicUser(actor), vip: isVipActive(st) });
    if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
    return res;
  }
  const target = seriesId ? db.series.find((x) => x.id === seriesId && x.published) : undefined;
  if (!target) {
    return NextResponse.json({ error: "series not found" }, { status: 404 });
  }
  if (action === "toggleSave") {
    const has = st.savedSeries.includes(target.id);
    st.savedSeries = has
      ? st.savedSeries.filter((x) => x !== target.id)
      : [...st.savedSeries, target.id];
    target.saveCount = Math.max(0, (target.saveCount ?? 0) + (has ? -1 : 1));
  } else if (action === "toggleLike") {
    const has = st.likedSeries.includes(target.id);
    st.likedSeries = has
      ? st.likedSeries.filter((x) => x !== target.id)
      : [...st.likedSeries, target.id];
    target.likeCount = Math.max(0, (target.likeCount ?? 0) + (has ? -1 : 1));
  } else if (action === "progress" && episode &&
      Number.isInteger(episode) && episode >= 1 && episode <= target.episodes.length) {
    st.progress[target.id] = episode;
  } else {
    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }
  await writeDb(db);
  const res = NextResponse.json({
    user: publicUser(actor), vip: isVipActive(st),
    likeCount: target.likeCount ?? 0, saveCount: target.saveCount ?? 0,
  });
  if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
  return res;
}
