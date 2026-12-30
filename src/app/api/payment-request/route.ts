import { NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/store";
import { COIN_PACKS } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Manual bKash/Nagad payment request (v1).
 * Viewer pays Mark's bKash/Nagad number and submits phone + TrxID here;
 * Mark approves from the admin panel, which credits coins / VIP.
 * No real payment gateway is integrated and prices are SAMPLE prices.
 */
export async function POST(req: Request) {
  const db = await readDb();
  const { packId, method, phone, trxId } = (await req.json().catch(() => ({}))) as {
    packId?: string; method?: string; phone?: string; trxId?: string;
  };
  const validPack = packId === "vip-monthly" || COIN_PACKS.some((p) => p.id === packId);
  if (!validPack || (method !== "bkash" && method !== "nagad") || !phone || !trxId) {
    return NextResponse.json({ error: "invalid payment request" }, { status: 400 });
  }
  const payment = {
    id: `pay-${Date.now()}`,
    packId: packId!,
    method: method as "bkash" | "nagad",
    phone,
    trxId,
    status: "pending" as const,
    createdAt: new Date().toISOString(),
  };
  db.payments.push(payment);
  await writeDb(db);
  return NextResponse.json({ ok: true, payment });
}
