import { NextResponse } from "next/server";
import { readDb, writeDb, verifyPassword, startSession, publicUser, isVipActive } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Email + password login (scrypt-hashed passwords, session cookie). */
export async function POST(req: Request) {
  const db = await readDb();
  const { email, password } = (await req.json().catch(() => ({}))) as {
    email?: string; password?: string;
  };
  const cleanEmail = String(email ?? "").trim().toLowerCase();
  const account = db.accounts.find((a) => a.email === cleanEmail);
  if (!account || !verifyPassword(String(password ?? ""), account.passwordHash)) {
    return NextResponse.json({ error: "wrong_credentials" }, { status: 401 });
  }
  const cookie = startSession(db, account.id);
  await writeDb(db);
  const me = { kind: "account" as const, id: account.id, ownerId: account.id, state: account.state, account };
  const res = NextResponse.json({ ok: true, user: publicUser(me), vip: isVipActive(account.state) });
  res.headers.append("Set-Cookie", cookie);
  return res;
}
