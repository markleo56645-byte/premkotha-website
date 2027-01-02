import { NextResponse } from "next/server";
import { readDb, writeDb, resolveActor, isVipActive, publicUser, googleEnabled, dbMode, viewsInDays } from "@/lib/store";
import { resolveVideoUrl, resolvePosterUrl } from "@/lib/video";

export const dynamic = "force-dynamic";

/** Public catalogue + current viewer (account or guest) + site settings.
 *  Locked episode video URLs are withheld server-side.
 *
 *  v37 slim mode (?slim=1, used by the website): episodes carry only
 *  {n, videoUrl, locked} — no per-episode titles/subtitles/durations
 *  the UI never shows — and legacy/duplicate series fields are dropped.
 *  With 100+ episodes per series and more series coming, that is most
 *  of the payload. Optional pagination: ?limit=24&offset=0 (series
 *  level) returns page:{offset,limit,total,hasMore}.
 *  Default mode is unchanged for the Android app. */
export async function GET(req: Request) {
  const db = await readDb();
  const actor = resolveActor(db, req);
  if (actor.setCookie) await writeDb(db); // persist new guest
  const params = new URL(req.url).searchParams;
  const lang = params.get("lang");
  const slim = params.get("slim") === "1";
  const vip = isVipActive(actor.state);
  const published = db.series
    .filter((x) => x.published)
    .filter((x) => !lang || x.lang === lang);
  const total = published.length;
  // Pagination only when explicitly asked; default/Android always
  // gets the full catalogue as before.
  const limitParam = Number(params.get("limit"));
  const offsetParam = Number(params.get("offset"));
  const paged = Number.isFinite(limitParam) && limitParam > 0;
  const limit = paged ? Math.min(100, Math.max(1, Math.floor(limitParam))) : total;
  const offset = paged && Number.isFinite(offsetParam)
    ? Math.min(total, Math.max(0, Math.floor(offsetParam))) : 0;
  const pageRows = paged ? published.slice(offset, offset + limit) : published;
  const series = pageRows.map((x) => {
    const viewsToday = viewsInDays(x, 1);
    const viewsWeek = viewsInDays(x, 7);
    const viewsMonth = viewsInDays(x, 30);
    const episodes = x.episodes.map((ep) => {
      // v55: free episodes -> public ImageKit URL; coin/VIP-unlocked
      // keep the signed media-proxy URL; locked withheld as before.
      const free = ep.n <= x.freeEpisodes;
      const open =
        free || vip ||
        actor.state.unlocked.includes(`${x.id}:${ep.n}`);
      return slim
        ? { n: ep.n, videoUrl: open ? resolveVideoUrl(ep.videoUrl, free) : "", locked: !open }
        : { ...ep, videoUrl: open ? resolveVideoUrl(ep.videoUrl, free) : "", locked: !open };
    });
    if (slim) {
      return {
        id: x.id, titleBn: x.titleBn, titleHi: x.titleHi,
        hookBn: x.hookBn, hookHi: x.hookHi,
        genreBn: x.genreBn, genreHi: x.genreHi, lang: x.lang,
        posterGradient: x.posterGradient, posterUrl: resolvePosterUrl(x.posterUrl),
        freeEpisodes: x.freeEpisodes, coinCost: x.coinCost,
        createdAt: x.createdAt,
        viewCount: x.viewCount ?? 0,
        likeCount: x.likeCount ?? 0,
        saveCount: x.saveCount ?? 0,
        viewsToday, viewsWeek, viewsMonth,
        episodeCount: x.episodes.length,
        episodes,
      };
    }
    const { viewDays: _buckets, ...pub } = x;
    return {
      ...pub, posterUrl: resolvePosterUrl(x.posterUrl),
      // Real counted views (v9) — never the legacy seed display strings.
      viewCount: x.viewCount ?? 0,
      likeCount: x.likeCount ?? 0,
      saveCount: x.saveCount ?? 0,
      viewsToday,
      viewsWeek,
      viewsMonth,
      // Android v2 app field names for the same values.
      viewsDaily: viewsToday,
      viewsWeekly: viewsWeek,
      viewsMonthly: viewsMonth,
      episodes,
    };
  });
  const settings = slim
    ? {
        vipPriceBdt: db.settings.vipPriceBdt,
        coinPacks: db.settings.coinPacks,
        bkashNumber: db.settings.bkashNumber,
        nagadNumber: db.settings.nagadNumber,
        adCoinReward: db.settings.adCoinReward,
        checkinRewards: db.settings.checkinRewards,
        notificationCoinReward: db.settings.notificationCoinReward,
      }
    : { ...db.settings, cloudinaryCloudName: "", cloudinaryUploadPreset: "" };
  const res = NextResponse.json({
    series, user: publicUser(actor), vip,
    // Cloudinary upload preset is admin-only; never expose it publicly.
    settings,
    googleEnabled: googleEnabled(),
    dbMode: dbMode(),
    ...(paged ? { page: { offset, limit, total, hasMore: offset + series.length < total } } : {}),
  });
  // Per-viewer payload (coins/unlocked URLs): never shared-cache it.
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("Vary", "Cookie");
  if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
  return res;
}
