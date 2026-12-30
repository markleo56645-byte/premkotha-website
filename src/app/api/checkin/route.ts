import { NextResponse } from "next/server";
import { readDb, writeDb, resolveActor, publicUser, todayDhaka } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Daily check-in + rewarded-ad coin grant. Rewards come from admin settings. */
export async function POST(req: Request) {
  const db = await readDb();
  const actor = resolveActor(db, req);
  const st = actor.state;
  const { action } = (await req.json().catch(() => ({}))) as { action?: string };
  const today = todayDhaka();
  const rewards = db.settings.checkinRewards?.length ? db.settings.checkinRewards : [5,5,10,10,15,15,30];

  if (action === "checkin") {
    if (st.lastCheckin === today) {
      return NextResponse.json({ error: "already_checked_in", user: publicUser(actor) }, { status: 409 });
    }
    const dayIndex = st.checkinDay % rewards.length;
    const reward = rewards[dayIndex];
    st.coins += reward;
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
    await writeDb(db);
    const res = NextResponse.json({ ok: true, reward, user: publicUser(actor) });
    if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
    return res;
  }

  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
