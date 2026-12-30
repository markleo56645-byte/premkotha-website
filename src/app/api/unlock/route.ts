import { NextResponse } from "next/server";
import { readDb, writeDb, isVipActive, episodeKey } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Episode unlock — enforced on the server, never trusted from the browser.
 * method: "coin" (deduct coins) | "ad" (rewarded ad watched) | "vip".
 * On success returns the episode video URL (HLS/MP4 from storage/CDN).
 * In production the returned URL should be a short-lived signed CDN link.
 */
export async function POST(req: Request) {
  const db = await readDb();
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
    ep.n <= series.freeEpisodes || isVipActive(db) || db.user.unlocked.includes(key);

  if (!alreadyOpen) {
    if (method === "coin") {
      if (db.user.coins < series.coinCost) {
        return NextResponse.json(
          { error: "not_enough_coins", coins: db.user.coins, cost: series.coinCost },
          { status: 402 }
        );
      }
      db.user.coins -= series.coinCost;
      db.user.unlocked.push(key);
    } else if (method === "ad") {
      // v1: simulated rewarded ad. Production: verify the ad network's
      // server-side reward callback (AdMob SSV) before granting.
      db.user.unlocked.push(key);
    } else if (method === "vip") {
      return NextResponse.json({ error: "vip_required" }, { status: 402 });
    } else {
      return NextResponse.json({ error: "method required" }, { status: 400 });
    }
    await writeDb(db);
  }
  return NextResponse.json({
    ok: true,
    videoUrl: ep.videoUrl,
    coins: db.user.coins,
    unlocked: db.user.unlocked,
  });
}
