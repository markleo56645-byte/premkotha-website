import type { Metadata, Viewport } from "next";
import "./globals.css";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import Script from "next/script";
import { videoCdnOrigin } from "@/lib/video";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || process.env.SITE_URL || "https://premkotha-website.onrender.com"),
  verification: { google: "penLCOxsTj0YEH7bPmmlOvATfDhcpPpIt9lJuAiCLTE" },
  other: { "google-adsense-account": "ca-pub-3396804333105338" },
  title: "PremKotha — A New Love Story Every Day",
  description:
    "PremKotha — Bangla and Hindi short dramas. A new twist in every episode. First episodes free, then watch with ads, coins or VIP. Made by Byte Dynamics.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "PremKotha", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#05070d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cdn = videoCdnOrigin();
  return (
    <html lang="en">
      <head>
        <link rel="dns-prefetch" href="https://pagead2.googlesyndication.com" />
        {cdn ? <link rel="preconnect" href={cdn} crossOrigin="anonymous" /> : null}
        {/* v36: AdSense loads after the page is idle (lazyOnload) so it
            never competes with first paint/catalogue/video start. */}
        <Script src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3396804333105338"
          crossOrigin="anonymous" strategy="lazyOnload" />
      </head>
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
