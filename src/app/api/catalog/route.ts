import { NextResponse } from "next/server";
import { readDb, isVipActive } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Public catalogue + sample-user state. Locked episode video URLs are
 *  withheld server-side; the client only receives them after unlock. */
export async function GET(req: Request) {
  const db = await readDb();
  const lang = new URL(req.url).searchParams.get("lang");
  const vip = isVipActive(db);
  const series = db.series
    .filter((x) => x.published)
    .filter((x) => !lang || x.lang === lang)
    .map((x) => ({
      ...x,
      episodes: x.episodes.map((ep) => {
        const open =
          ep.n <= x.freeEpisodes ||
          vip ||
          db.user.unlocked.includes(`${x.id}:${ep.n}`);
        return { ...ep, videoUrl: open ? ep.videoUrl : "", locked: !open };
      }),
    }));
  return NextResponse.json({ series, user: db.user, vip });
}
