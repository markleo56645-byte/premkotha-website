import { NextResponse } from "next/server";
import { readDb, writeDb, resolveActor } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Manual bKash/Nagad payment request.
 * Viewer sends money to Mark's number (shown from admin settings) and
 * submits phone + TrxID; Mark approves in admin, crediting coin/VIP to
 * that viewer's account (or guest state).
 */
export async function POST(req: Request) {
  const db = await readDb();
  const actor = resolveActor(db, req);
  const { packId, method, phone, trxId } = (await req.json().catch(() => ({}))) as {
    packId?: string; method?: string; phone?: string; trxId?: string;
  };
  const validPack =
    packId === "vip-monthly" || db.settings.coinPacks.some((p) => p.id === packId);
  const cleanPhone = String(phone ?? "").replace(/[\s-]/g, "");
  const cleanTrx = String(trxId ?? "").trim().toUpperCase();
  if (!validPack || (method !== "bkash" && method !== "nagad")) {
    return NextResponse.json({ error: "invalid payment request" }, { status: 400 });
  }
  if (!/^(\+?880|0)1[3-9]\d{8}$/.test(cleanPhone)) {
    return NextResponse.json({ error: "invalid_phone" }, { status: 400 });
  }
  if (!/^[A-Z0-9]{6,20}$/.test(cleanTrx)) {
    return NextResponse.json({ error: "invalid_trx" }, { status: 400 });
  }
  if (db.payments.some((p) => p.trxId.toUpperCase() === cleanTrx && p.status !== "rejected")) {
    return NextResponse.json({ error: "trx_already_used" }, { status: 409 });
  }
  const payment = {
    id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ownerId: actor.ownerId,
    packId: packId!,
    method: method as "bkash" | "nagad",
    phone: cleanPhone.slice(0, 20),
    trxId: cleanTrx,
    status: "pending" as const,
    createdAt: new Date().toISOString(),
  };
  db.payments.push(payment);
  await writeDb(db);
  const res = NextResponse.json({ ok: true, payment });
  if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
  return res;
}
