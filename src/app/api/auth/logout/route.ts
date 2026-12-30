import { NextResponse } from "next/server";
import { readDb, writeDb, endSession, resolveActor, publicUser, isVipActive } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const db = await readDb();
  const clear = endSession(db, req);
  await writeDb(db);
  const actor = resolveActor(db, new Request(req.url)); // fresh guest view
  const res = NextResponse.json({ ok: true, user: publicUser(actor), vip: isVipActive(actor.state) });
  res.headers.append("Set-Cookie", clear);
  if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
  return res;
}
