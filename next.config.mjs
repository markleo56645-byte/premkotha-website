/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["pg"],
  // Big-site basics: gzip/brotli compression of HTML/JSON/CSS/JS.
  compress: true,
  poweredByHeader: false,
  // Poster optimisation: modern formats + phone-sized variants, cached
  // for a year (poster file names change when artwork changes).
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 430, 640, 828, 1080],
    imageSizes: [96, 160, 240, 360],
    minimumCacheTTL: 31536000,
  },
  async headers() {
    return [
      {
        source: "/posters/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/icons/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // Never cache the worker script: phones must see a new version
        // on the next visit so layout fixes apply immediately.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Content-Type", value: "application/manifest+json" },
        ],
      },
      {
        // HTML shell: always revalidate so new deploys (new CSS/JS
        // hashes) reach phones at once; hashed assets stay immutable.
        source: "/",
        headers: [{ key: "Cache-Control", value: "private, no-cache, must-revalidate" }],
      },
      {
        source: "/series/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-cache, must-revalidate" }],
      },
      {
        source: "/privacy",
        headers: [{ key: "Cache-Control", value: "private, no-cache, must-revalidate" }],
      },
      {
        // Per-viewer API payloads (coins/unlocked URLs): never cache.
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Vary", value: "Cookie" },
        ],
      },
      {
        // v54 media proxy: posters public-cacheable, episodes private.
        // (After the /api rule so these win for /api/media/*.)
        source: "/api/media/:path*.jpg",
        headers: [{ key: "Cache-Control", value: "public, max-age=21600" }],
      },
      {
        source: "/api/media/:path*.mp4",
        headers: [{ key: "Cache-Control", value: "private, max-age=3600" }],
      },
      {
        // Hashed build assets are immutable by name.
        source: "/_next/static/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/ads.txt",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};
export default nextConfig;
