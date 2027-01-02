import { NextResponse } from "next/server";
import { readDb, writeDb, checkAdmin, dbMode } from "@/lib/store";
import { isContentLang } from "@/lib/types";
import { resolvePosterUrl } from "@/lib/video";
import type { Series, UserState } from "@/lib/types";

export const dynamic = "force-dynamic";

const unauthorized = () => NextResponse.json({ error: "unauthorized" }, { status: 401 });

/** Admin: everything — series, payments, settings, account counts. */
export async function GET(req: Request) {
  if (!checkAdmin(req)) return unauthorized();
  const db = await readDb();
  return NextResponse.json({
    series: db.series.map((x) => ({ ...x, posterUrl: resolvePosterUrl(x.posterUrl) })),
    payments: db.payments,
    settings: {
      ...db.settings,
      cloudinaryCloudName: db.settings.cloudinaryCloudName || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || "",
      cloudinaryUploadPreset: db.settings.cloudinaryUploadPreset || process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || process.env.CLOUDINARY_UPLOAD_PRESET || "",
    },
    dbMode: dbMode(),
    users: db.accounts.map((a) => ({
      id: a.id, email: a.email, name: a.name, createdAt: a.createdAt,
      coins: a.state.coins, vipUntil: a.state.vipUntil,
      unlocked: a.state.unlocked.length, saved: a.state.savedSeries.length,
    })),
    stats: {
      accounts: db.accounts.length,
      guests: Object.keys(db.guests).length,
      pendingPayments: db.payments.filter((p) => p.status === "pending").length,
    },
  });
}

/** Admin: add a series (episode slots) or add one episode. */
export async function POST(req: Request) {
  if (!checkAdmin(req)) return unauthorized();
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
      videoUrl: String(body.videoUrl),
      durationSec: Number(body.durationSec) || 90,
      subtitleBn: body.subtitleBn || "",
      subtitleHi: body.subtitleHi || "",
    });
    await writeDb(db);
    return NextResponse.json({ ok: true, series });
  }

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
    lang: isContentLang(body.lang) ? body.lang : "bn",
    posterGradient: String(body.posterGradient || "linear-gradient(160deg,#1d4ed8,#db2777)"),
    posterUrl: body.posterUrl ? String(body.posterUrl) : undefined,
    freeEpisodes: Math.max(0, Number(body.freeEpisodes ?? 5) || 0),
    coinCost: Math.max(1, Number(body.coinCost) || 20),
    published: body.published !== false,
    views: "০", likes: "০",
    viewCount: 0, viewDays: {}, createdAt: new Date().toISOString(),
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

function ownerState(db: Awaited<ReturnType<typeof readDb>>, ownerId: string): UserState | null {
  if (ownerId.startsWith("guest:")) return db.guests[ownerId.slice(6)] ?? null;
  return db.accounts.find((a) => a.id === ownerId)?.state ?? null;
}

/** Admin: settings, series fields, episode URLs, payment approval. */
export async function PATCH(req: Request) {
  if (!checkAdmin(req)) return unauthorized();
  const db = await readDb();
  const body = await req.json().catch(() => ({}));

  if (body.action === "updateSettings") {
    const s = body.settings ?? {};
    if (s.vipPriceBdt !== undefined) db.settings.vipPriceBdt = Math.max(0, Number(s.vipPriceBdt) || 0);
    if (Array.isArray(s.coinPacks)) {
      db.settings.coinPacks = s.coinPacks.slice(0, 6).map((p: Record<string, unknown>, i: number) => ({
        id: String(p.id || `pack-${i + 1}`),
        coins: Math.max(0, Number(p.coins) || 0),
        bonus: Math.max(0, Number(p.bonus) || 0),
        priceBdt: Math.max(0, Number(p.priceBdt) || 0),
      }));
    }
    if (s.bkashNumber !== undefined) db.settings.bkashNumber = String(s.bkashNumber).trim().slice(0, 20);
    if (s.nagadNumber !== undefined) db.settings.nagadNumber = String(s.nagadNumber).trim().slice(0, 20);
    if (s.adCoinReward !== undefined) db.settings.adCoinReward = Math.max(0, Number(s.adCoinReward) || 0);
    if (s.notificationCoinReward !== undefined) {
      db.settings.notificationCoinReward = Math.max(0, Number(s.notificationCoinReward) || 0);
    }
    if (s.appVersionCode !== undefined) db.settings.appVersionCode = Math.max(0, Math.floor(Number(s.appVersionCode) || 0));
    if (s.appVersionName !== undefined) db.settings.appVersionName = String(s.appVersionName).trim().slice(0, 20);
    if (s.appDownloadUrl !== undefined) db.settings.appDownloadUrl = String(s.appDownloadUrl).trim().slice(0, 500);
    if (s.cloudinaryCloudName !== undefined) db.settings.cloudinaryCloudName = String(s.cloudinaryCloudName).trim().slice(0, 100);
    if (s.cloudinaryUploadPreset !== undefined) db.settings.cloudinaryUploadPreset = String(s.cloudinaryUploadPreset).trim().slice(0, 100);
    if (Array.isArray(s.checkinRewards)) {
      db.settings.checkinRewards = s.checkinRewards.slice(0, 7).map((n: unknown) => Math.max(0, Number(n) || 0));
    }
    await writeDb(db);
    return NextResponse.json({ ok: true, settings: db.settings });
  }

  if (body.action === "approvePayment" || body.action === "rejectPayment") {
    const payment = db.payments.find((p) => p.id === body.paymentId);
    if (!payment) return NextResponse.json({ error: "payment not found" }, { status: 404 });
    if (payment.status !== "pending") {
      return NextResponse.json({ error: "already decided" }, { status: 409 });
    }
    payment.status = body.action === "approvePayment" ? "approved" : "rejected";
    if (payment.status === "approved") {
      const st = ownerState(db, payment.ownerId);
      if (st) {
        if (payment.packId === "vip-monthly") {
          const base = st.vipUntil && new Date(st.vipUntil) > new Date()
            ? new Date(st.vipUntil) : new Date();
          base.setDate(base.getDate() + 30);
          st.vipUntil = base.toISOString();
        } else {
          const pack = db.settings.coinPacks.find((p) => p.id === payment.packId);
          if (pack) st.coins += pack.coins + pack.bonus;
        }
      }
    }
    await writeDb(db);
    return NextResponse.json({ ok: true, payments: db.payments });
  }

  const series = db.series.find((x) => x.id === body.seriesId);
  if (!series) return NextResponse.json({ error: "series not found" }, { status: 404 });

  if (body.action === "updateEpisode") {
    const ep = series.episodes.find((e) => e.n === Number(body.episode));
    if (!ep) return NextResponse.json({ error: "episode not found" }, { status: 404 });
    if (body.videoUrl !== undefined) ep.videoUrl = String(body.videoUrl).trim();
    if (body.subtitleBn !== undefined) ep.subtitleBn = String(body.subtitleBn);
    if (body.subtitleHi !== undefined) ep.subtitleHi = String(body.subtitleHi);
    if (body.durationSec !== undefined) ep.durationSec = Math.max(1, Number(body.durationSec) || 90);
    await writeDb(db);
    return NextResponse.json({ ok: true, series });
  }

  // updateSeries fields (poster URL/upload data URL, titles, hooks, rules)
  if (typeof body.published === "boolean") series.published = body.published;
  if (body.freeEpisodes !== undefined) series.freeEpisodes = Math.max(0, Number(body.freeEpisodes) || 0);
  if (body.coinCost !== undefined) series.coinCost = Math.max(1, Number(body.coinCost) || 20);
  if (body.posterUrl !== undefined) {
    const url = String(body.posterUrl);
    if (url.length > 3_000_000) {
      return NextResponse.json({ error: "poster too large (max ~2MB)" }, { status: 413 });
    }
    series.posterUrl = url || undefined;
  }
  if (isContentLang(body.lang)) series.lang = body.lang;
  for (const k of ["titleBn","titleHi","hookBn","hookHi","genreBn","genreHi"] as const) {
    if (body[k] !== undefined) series[k] = String(body[k]);
  }
  await writeDb(db);
  return NextResponse.json({ ok: true, series });
}
