import { NextResponse } from "next/server";
import crypto from "crypto";
import { readDb, writeDb, resolveActor, hashPassword, startSession, publicUser, isVipActive } from "@/lib/store";
import { newUserState, grantWelcomeCoins } from "@/lib/seed";

export const dynamic = "force-dynamic";

/** Email + password registration. Guest progress/coins carry into the account. */
export async function POST(req: Request) {
  const db = await readDb();
  const actor = resolveActor(db, req);
  const { name, email, password } = (await req.json().catch(() => ({}))) as {
    name?: string; email?: string; password?: string;
  };
  const cleanEmail = String(email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }
  if (!password || password.length < 6) {
    return NextResponse.json({ error: "weak_password" }, { status: 400 });
  }
  if (db.accounts.some((a) => a.email === cleanEmail)) {
    return NextResponse.json({ error: "email_taken" }, { status: 409 });
  }
  const displayName = String(name ?? "").trim().slice(0, 60) || cleanEmail.split("@")[0];
  const state = actor.kind === "guest" ? actor.state : newUserState(displayName);
  state.name = displayName;
  grantWelcomeCoins(state); // v46: +100 once, new account only
  const account = {
    id: `acc-${crypto.randomUUID()}`,
    email: cleanEmail,
    name: displayName,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
    state,
  };
  db.accounts.push(account);
  if (actor.kind === "guest") delete db.guests[actor.id];
  // Re-point any pending guest payments to the new account.
  for (const p of db.payments) if (p.ownerId === actor.ownerId) p.ownerId = account.id;
  const cookie = startSession(db, account.id);
  await writeDb(db);
  const me = { kind: "account" as const, id: account.id, ownerId: account.id, state, account };
  const res = NextResponse.json({ ok: true, user: publicUser(me), vip: isVipActive(state) });
  res.headers.append("Set-Cookie", cookie);
  return res;
}
