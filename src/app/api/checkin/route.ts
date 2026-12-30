import { NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/store";

export const dynamic = "force-dynamic";

const CHECKIN_REWARDS = [5, 5, 10, 10, 15, 15, 30]; // day 1..7 coins

/** Daily check-in + rewarded-ad coin grant (simulated ad in v1). */
export async function POST(req: Request) {
  const db = await readDb();
  const { action } = (await req.json().catch(() => ({}))) as { action?: string };
  const today = new Date().toISOString().slice(0, 10);

  if (action === "checkin") {
    if (db.user.lastCheckin === today) {
      return NextResponse.json({ error: "already_checked_in", user: db.user }, { status: 409 });
    }
    const dayIndex = db.user.checkinDay % 7;
    const reward = CHECKIN_REWARDS[dayIndex];
    db.user.coins += reward;
    db.user.checkinDay = dayIndex + 1;
    db.user.lastCheckin = today;
    await writeDb(db);
    return NextResponse.json({ ok: true, reward, user: db.user });
  }

  if (action === "adCoin") {
    // v1 simulated rewarded ad; production verifies AdMob SSV callback.
    db.user.coins += 5;
    await writeDb(db);
    return NextResponse.json({ ok: true, reward: 5, user: db.user });
  }

  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
