import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  other: { "google-adsense-account": "ca-pub-3396804333105338" },
  title: "PremKotha (প্রেমকথা) — প্রতিদিন নতুন প্রেমের গল্প",
  description:
    "PremKotha — বাংলা ও হিন্দি ছোট ড্রামা। প্রতি পর্বে নতুন মোড়। প্রথম পর্বগুলো ফ্রি, পরে বিজ্ঞাপন, coin বা VIP দিয়ে দেখুন। Byte Dynamics-এর তৈরি।",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn">
      <head>
        <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3396804333105338" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
