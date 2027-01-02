import { NextResponse } from "next/server";
import { readDb, writeDb, resolveActor, isVipActive, episodeKey, publicUser, todayDhaka } from "@/lib/store";
import { resolveVideoUrl } from "@/lib/video";

export const dynamic = "force-dynamic";

/**
 * Episode unlock — enforced on the server, never trusted from the browser.
 * method: "coin" (deduct coins) | "ad" (rewarded ad completed: grants
 * coins to the wallet, does NOT unlock — v46) | "vip" |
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
      // v46 (Mark, 2027-01-02): one ad grants 30 coins to the wallet
      // (settings.adCoinReward); it does NOT unlock episodes directly.
      // The viewer then spends coins (20/episode) to unlock. Same
      // 10/day cap as the Rewards-tab ad coin, shared counter.
      const reward = db.settings.adCoinReward ?? 30;
      const today = todayDhaka();
      if (st.adCoinDay !== today) { st.adCoinDay = today; st.adCoinCount = 0; }
      if ((st.adCoinCount ?? 0) >= 10) {
        return NextResponse.json(
          { error: "ad_coin_limit", coins: st.coins, user: publicUser(actor) },
          { status: 429 });
      }
      st.adCoinCount = (st.adCoinCount ?? 0) + 1;
      st.coins += reward;
      st.earnedCoins = (st.earnedCoins ?? 0) + reward;
      await writeDb(db);
      const res = NextResponse.json({
        ok: true, reward, coins: st.coins, unlocked: st.unlocked,
        user: publicUser(actor),
      });
      if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
      return res;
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
