import { NextResponse } from "next/server";
import { readDb, writeDb, resolveActor, isVipActive, episodeKey, publicUser } from "@/lib/store";
import { resolveVideoUrl } from "@/lib/video";

export const dynamic = "force-dynamic";

/**
 * Episode unlock — enforced on the server, never trusted from the browser.
 * method: "coin" (deduct coins) | "ad" (rewarded ad completed) | "vip" |
 * "auto" (v9 auto-unlock: only when the viewer saved autoUnlock=true;
 * deducts coins like "coin", otherwise refuses — the client cannot
 * spend coins silently without that stored preference).
 * First N episodes are free; VIP opens everything. On success returns the
 * episode video URL. (In production the URL should be a short-lived
 * signed CDN link once video storage supports signing.)
 */
export async function POST(req: Request) {
  const db = await readDb();
  const actor = resolveActor(db, req);
  const st = actor.state;
  const { seriesId, episode, method } = (await req.json().catch(() => ({}))) as {
    seriesId?: string; episode?: number; method?: string;
  };
  const series = db.series.find((x) => x.id === seriesId && x.published);
  const ep = series?.episodes.find((e) => e.n === episode);
  if (!series || !ep) {
    return NextResponse.json({ error: "episode not found" }, { status: 404 });
  }
  const key = episodeKey(series.id, ep.n);
  const alreadyOpen =
    ep.n <= series.freeEpisodes || isVipActive(st) || st.unlocked.includes(key);

  if (!alreadyOpen) {
    if (method === "auto" && !st.autoUnlock) {
      return NextResponse.json({ error: "auto_unlock_off" }, { status: 403 });
    } else if (method === "coin" || method === "auto") {
      if (st.coins < series.coinCost) {
        return NextResponse.json(
          { error: "not_enough_coins", coins: st.coins, cost: series.coinCost },
          { status: 402 });
      }
      st.coins -= series.coinCost;
      st.unlocked.push(key);
    } else if (method === "ad") {
      // Rewarded ad completed on the client (AdSense H5 rewarded when
      // configured; see components/RewardedAd.tsx). Web ads have no
      // server-side verification callback like AdMob SSV in the app.
      // One rewarded ad unlocks 3 episodes: this one and the next two
      // (v23, Mark's rule; first free episodes unchanged).
      for (let n = ep.n; n <= ep.n + 2; n++) {
        if (series.episodes.some((e) => e.n === n)) {
          const k = episodeKey(series.id, n);
          if (!st.unlocked.includes(k)) st.unlocked.push(k);
        }
      }
    } else if (method === "vip") {
      return NextResponse.json({ error: "vip_required" }, { status: 402 });
    } else {
      return NextResponse.json({ error: "method required" }, { status: 400 });
    }
  }
  await writeDb(db);
  const res = NextResponse.json({
    ok: true, videoUrl: resolveVideoUrl(ep.videoUrl),
    coins: st.coins, unlocked: st.unlocked, user: publicUser(actor),
  });
  if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
  return res;
}
