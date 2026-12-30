import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readDb } from "@/lib/store";
import { Logo } from "@/components/icons";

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
    title: `${s.titleBn} — PremKotha (প্রেমকথা)`,
    description: `${s.hookBn} ${s.episodes.length} পর্ব, প্রথম ${s.freeEpisodes} পর্ব ফ্রি। PremKotha-তে দেখুন।`,
    openGraph: {
      title: `${s.titleBn} — PremKotha`,
      description: s.hookBn,
      images: s.posterUrl ? [{ url: s.posterUrl }] : [],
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
        {s.posterUrl && <img className="banner-img" src={s.posterUrl} alt={s.titleBn} width={720} height={960} decoding="async" />}
        <div className="banner-shade" />
        <span className="badge free" style={{ alignSelf: "flex-start" }}>FREE</span>
        <div className="b-title">{s.titleBn}</div>
        <div className="b-sub">{s.titleHi}</div>
      </div>
      <p style={{ color: "var(--muted)", lineHeight: 1.8, fontSize: 16 }}>{s.hookBn}</p>
      <p style={{ color: "var(--muted2)", lineHeight: 1.8, marginTop: 8 }}>{s.hookHi}</p>
      <p style={{ marginTop: 16, fontWeight: 700 }}>
        {String(s.episodes.length).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)])} পর্ব · {s.genreBn} · প্রথম {String(s.freeEpisodes).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)])} পর্ব ফ্রি
      </p>
      <Link href={`/?play=${s.id}:1`} className="primary-btn"
        style={{ display: "block", textAlign: "center", marginTop: 22 }}>
        এখনই দেখুন — ফ্রি
      </Link>
      <p className="sample-note" style={{ marginTop: 18 }}>
        PremKotha · Byte Dynamics-এর তৈরি
      </p>
    </div>
  );
}
