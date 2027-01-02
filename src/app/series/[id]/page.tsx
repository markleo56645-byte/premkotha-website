import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readDb } from "@/lib/store";
import { Logo } from "@/components/icons";
import { contentLanguageLabel } from "@/lib/types";
import { resolvePosterUrl } from "@/lib/video";
import type { Series } from "@/lib/types";

const sTitle = (s: Series) =>
  s.lang === "hi" ? s.titleHi || s.titleBn : s.titleBn || s.titleHi;
const sHook = (s: Series) =>
  s.lang === "hi" ? s.hookHi || s.hookBn : s.hookBn || s.hookHi;

export const dynamic = "force-dynamic";

/** SEO series page — findable on Google by series name, links into the app. */
export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> }
): Promise<Metadata> {
  const { id } = await params;
  const db = await readDb();
  const s = db.series.find((x) => x.id === id && x.published);
  if (!s) return { title: "PremKotha" };
  return {
    title: `${sTitle(s)} — PremKotha`,
    description: `${sHook(s)} ${s.episodes.length} episodes, first ${s.freeEpisodes} free. Watch on PremKotha.`,
    openGraph: {
      title: `${sTitle(s)} — PremKotha`,
      description: sHook(s),
      images: resolvePosterUrl(s.posterUrl) ? [{ url: resolvePosterUrl(s.posterUrl)! }] : [],
    },
  };
}

export default async function SeriesPage(
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = await readDb();
  const s = db.series.find((x) => x.id === id && x.published);
  if (!s) notFound();

  return (
    <div className="admin-wrap" style={{ maxWidth: 640 }}>
      <Link href="/" aria-label="PremKotha home"><Logo size={36} /></Link>
      <div className="banner" style={{ background: s.posterGradient, marginTop: 24, minHeight: 320 }}>
        {resolvePosterUrl(s.posterUrl) && <img className="banner-img" src={resolvePosterUrl(s.posterUrl)} alt={sTitle(s)} width={720} height={960} decoding="async" />}
        <div className="banner-shade" />
        <span className="badge free" style={{ alignSelf: "flex-start" }}>FREE</span>
        <div className="b-title">{sTitle(s)}</div>
        <div className="b-sub">{contentLanguageLabel(s.lang)} · {s.episodes.length} Episodes</div>
      </div>
      <p style={{ color: "var(--muted)", lineHeight: 1.8, fontSize: 16 }}>{sHook(s)}</p>
      <p style={{ marginTop: 16, fontWeight: 700 }}>
        {s.episodes.length} Episodes · First {s.freeEpisodes} episodes free
      </p>
      <Link href={`/?play=${s.id}:1`} className="primary-btn"
        style={{ display: "block", textAlign: "center", marginTop: 22 }}>
        Watch Now — Free
      </Link>
      <p className="sample-note" style={{ marginTop: 18 }}>
        PremKotha · Made by Byte Dynamics
      </p>
    </div>
  );
}
