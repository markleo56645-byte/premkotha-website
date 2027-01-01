import { NextResponse } from "next/server";
import { readDb, writeDb, resolveActor, isVipActive, publicUser, googleEnabled, dbMode, viewsInDays } from "@/lib/store";
import { resolveVideoUrl } from "@/lib/video";

export const dynamic = "force-dynamic";

/** Public catalogue + current viewer (account or guest) + site settings.
 *  Locked episode video URLs are withheld server-side. */
export async function GET(req: Request) {
  const db = await readDb();
  const actor = resolveActor(db, req);
  if (actor.setCookie) await writeDb(db); // persist new guest
  const lang = new URL(req.url).searchParams.get("lang");
  const vip = isVipActive(actor.state);
  const series = db.series
    .filter((x) => x.published)
    .filter((x) => !lang || x.lang === lang)
    .map((x) => {
      const { viewDays: _buckets, ...pub } = x;
      const viewsToday = viewsInDays(x, 1);
      const viewsWeek = viewsInDays(x, 7);
      const viewsMonth = viewsInDays(x, 30);
      return {
      ...pub,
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
      episodes: x.episodes.map((ep) => {
        const open =
          ep.n <= x.freeEpisodes || vip ||
          actor.state.unlocked.includes(`${x.id}:${ep.n}`);
        return { ...ep, videoUrl: open ? resolveVideoUrl(ep.videoUrl) : "", locked: !open };
      }),
      };
    });
  const res = NextResponse.json({
    series, user: publicUser(actor), vip,
    // Cloudinary upload preset is admin-only; never expose it publicly.
    settings: { ...db.settings, cloudinaryCloudName: "", cloudinaryUploadPreset: "" },
    googleEnabled: googleEnabled(),
    dbMode: dbMode(),
  });
  if (actor.setCookie) res.headers.append("Set-Cookie", actor.setCookie);
  return res;
}
