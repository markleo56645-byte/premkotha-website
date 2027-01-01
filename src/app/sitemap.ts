import type { MetadataRoute } from "next";
import { readDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL || process.env.SITE_URL || "https://premkotha-website.onrender.com";
  let series: MetadataRoute.Sitemap = [];
  try {
    const db = await readDb();
    series = db.series.filter((s) => s.published).map((s) => ({
      url: `${base}/series/${s.id}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    }));
  } catch { /* home still listed if DB is waking */ }
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/privacy`, changeFrequency: "monthly", priority: 0.3 },
    ...series,
  ];
}
