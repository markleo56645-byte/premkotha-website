import { NextResponse } from "next/server";
import { readDb, writeDb, resolveActor, publicUser, todayDhaka } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Daily check-in (escalating day 1..7), rewarded-ad coin grant (cap
 *  10/day) and the one-time notification coin. Rewards come from admin
 *  settings. Dates are Dhaka dates. */
export async function POST(req: Request) {
  const db = await readDb();
  const actor = resolveActor(db, req);
  const st = actor.state;
  const { action } = (await req.json().catch(() => ({}))) as { action?: string };
  const today = todayDhaka();
  const rewards = db.settings.checkinRewards?.length ? db.settings.checkinRewards : [20,40,60,80,100,150,250];

  if (action === "checkin") {
    if (st.lastCheckin === today) {
      return NextResponse.json({ error: "already_checked_in", user: publicUser(actor) }, { status: 409 });
    }
    const dayIndex = st.checkinDay % rewards.length;
    const reward = rewards[dayIndex];
    st.coins += reward;
    st.earnedCoins = (st.earnedCoins ?? 0) + reward;
    st.checkinDay = dayIndex + 1;
    st.lastCheckin = today;
    await writeDb(db);
    const res = NextResponse.json({ ok: true, reward, user: publicUser(actor) });
    if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
    return res;
  }

  if (action === "adCoin") {
    const reward = db.settings.adCoinReward ?? 5;
    if (st.adCoinDay !== today) { st.adCoinDay = today; st.adCoinCount = 0; }
    if ((st.adCoinCount ?? 0) >= 10) {
      return NextResponse.json({ error: "ad_coin_limit", user: publicUser(actor) }, { status: 429 });
    }
    st.adCoinCount = (st.adCoinCount ?? 0) + 1;
    st.coins += reward;
    st.earnedCoins = (st.earnedCoins ?? 0) + reward;
    await writeDb(db);
    const res = NextResponse.json({ ok: true, reward, user: publicUser(actor) });
    if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
    return res;
  }

  if (action === "notificationCoin") {
    // Client calls this only after the browser actually granted the
    // Notification permission; the server grants the coin once per
    // viewer (guest or account) and never again.
    if (st.notifCoinClaimed) {
      return NextResponse.json(
        { error: "already_claimed", user: publicUser(actor) }, { status: 409 });
    }
    const reward = Math.max(0, db.settings.notificationCoinReward ?? 20);
    st.notifCoinClaimed = true;
    st.coins += reward;
    st.earnedCoins = (st.earnedCoins ?? 0) + reward;
    await writeDb(db);
    const res = NextResponse.json({ ok: true, reward, user: publicUser(actor) });
    if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
    return res;
  }

  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
