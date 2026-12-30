import { NextResponse } from "next/server";
import { readDb, writeDb, checkAdmin } from "@/lib/store";
import { COIN_PACKS } from "@/lib/types";
import type { Series } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Admin: list everything (including unpublished + payment requests). */
export async function GET(req: Request) {
  if (!checkAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = await readDb();
  return NextResponse.json({ series: db.series, payments: db.payments, user: db.user });
}

/** Admin: add a series (with generated episode slots) or add one episode. */
export async function POST(req: Request) {
  if (!checkAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = await readDb();
  const body = await req.json().catch(() => ({}));

  if (body.action === "addEpisode") {
    const series = db.series.find((x) => x.id === body.seriesId);
    if (!series || !body.videoUrl) {
      return NextResponse.json({ error: "seriesId and videoUrl required" }, { status: 400 });
    }
    const n = series.episodes.length + 1;
    series.episodes.push({
      n,
      titleBn: body.titleBn || `পর্ব ${n}`,
      titleHi: body.titleHi || `एपिसोड ${n}`,
      videoUrl: body.videoUrl,
      durationSec: Number(body.durationSec) || 90,
      subtitleBn: body.subtitleBn || "",
      subtitleHi: body.subtitleHi || "",
    });
    await writeDb(db);
    return NextResponse.json({ ok: true, series });
  }

  // addSeries
  const titleBn = String(body.titleBn || "").trim();
  if (!titleBn) return NextResponse.json({ error: "titleBn required" }, { status: 400 });
  const id =
    String(body.id || titleBn).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    `series-${Date.now()}`;
  if (db.series.some((x) => x.id === id)) {
    return NextResponse.json({ error: "id already exists" }, { status: 409 });
  }
  const episodeCount = Math.min(200, Math.max(1, Number(body.episodeCount) || 60));
  const series: Series = {
    id,
    titleBn,
    titleHi: String(body.titleHi || titleBn),
    hookBn: String(body.hookBn || ""),
    hookHi: String(body.hookHi || ""),
    genreBn: String(body.genreBn || "প্রেম"),
    genreHi: String(body.genreHi || "प्रेम"),
    lang: body.lang === "hi" ? "hi" : "bn",
    posterGradient: String(body.posterGradient || "linear-gradient(160deg,#1d4ed8,#db2777)"),
    posterUrl: body.posterUrl || undefined,
    freeEpisodes: Math.max(0, Number(body.freeEpisodes) ?? 5),
    coinCost: Math.max(1, Number(body.coinCost) || 10),
    published: body.published !== false,
    views: "০", likes: "০",
    episodes: Array.from({ length: episodeCount }, (_, i) => ({
      n: i + 1,
      titleBn: `পর্ব ${i + 1}`,
      titleHi: `एपिसोड ${i + 1}`,
      videoUrl: String(body.videoUrl || ""),
      durationSec: 90,
      subtitleBn: "", subtitleHi: "",
    })),
  };
  db.series.unshift(series);
  await writeDb(db);
  return NextResponse.json({ ok: true, series });
}

/** Admin: publish/unpublish, free-episode count, coin cost, payment approval. */
export async function PATCH(req: Request) {
  if (!checkAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = await readDb();
  const body = await req.json().catch(() => ({}));

  if (body.action === "approvePayment" || body.action === "rejectPayment") {
    const payment = db.payments.find((p) => p.id === body.paymentId);
    if (!payment) return NextResponse.json({ error: "payment not found" }, { status: 404 });
    payment.status = body.action === "approvePayment" ? "approved" : "rejected";
    if (payment.status === "approved") {
      if (payment.packId === "vip-monthly") {
        const until = new Date();
        until.setDate(until.getDate() + 30);
        db.user.vipUntil = until.toISOString();
      } else {
        const pack = COIN_PACKS.find((p) => p.id === payment.packId);
        if (pack) db.user.coins += pack.coins + pack.bonus;
      }
    }
    await writeDb(db);
    return NextResponse.json({ ok: true, payments: db.payments, user: db.user });
  }

  const series = db.series.find((x) => x.id === body.seriesId);
  if (!series) return NextResponse.json({ error: "series not found" }, { status: 404 });
  if (typeof body.published === "boolean") series.published = body.published;
  if (body.freeEpisodes !== undefined) series.freeEpisodes = Math.max(0, Number(body.freeEpisodes) || 0);
  if (body.coinCost !== undefined) series.coinCost = Math.max(1, Number(body.coinCost) || 10);
  await writeDb(db);
  return NextResponse.json({ ok: true, series });
}
