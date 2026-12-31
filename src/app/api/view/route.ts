import { NextResponse } from "next/server";
import { readDb, writeDb, recordView, viewsInDays } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Count one real series view. The client calls this when an episode
 * player actually opens — never on catalogue load — so Popular / Top
 * Rank numbers are honest counted views, bucketed by Dhaka day for
 * Daily / Weekly / Monthly ranking.
 */
export async function POST(req: Request) {
  const db = await readDb();
  const { seriesId } = (await req.json().catch(() => ({}))) as { seriesId?: string };
  const series = db.series.find((x) => x.id === seriesId && x.published);
  if (!series) {
    return NextResponse.json({ error: "series not found" }, { status: 404 });
  }
  recordView(series);
  await writeDb(db);
  return NextResponse.json({
    ok: true,
    seriesId: series.id,
    viewCount: series.viewCount ?? 0,
    viewsToday: viewsInDays(series, 1),
    viewsWeek: viewsInDays(series, 7),
    viewsMonth: viewsInDays(series, 30),
  });
}
