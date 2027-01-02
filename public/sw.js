/* PremKotha service worker — updates must reach phones immediately.
   Rules: never cache /api or /admin (login, coin, VIP stay live);
   HTML/navigation network-first with no-store (never a stale shell);
   hashed Next.js assets cache-first; posters/icons cache-first. */
const VERSION = "premkotha-v57";
const STATIC_CACHE = VERSION + "-static";
const IMAGE_CACHE = VERSION + "-images";
const PAGE_CACHE = VERSION + "-pages";
const PRECACHE = ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (e) => {
  // Do NOT precache "/" — a cached shell is what served the old layout.
  e.waitUntil(
    caches.open(STATIC_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  const keep = [STATIC_CACHE, IMAGE_CACHE, PAGE_CACHE];
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  // v37: Cloudinary POSTER images cache-first (repeat opens / tab
  // switches fetch no poster bytes). Video (/video/upload/) is never
  // cached — streaming stays live and storage stays small.
  if ((url.hostname === "res.cloudinary.com" && url.pathname.includes("/image/upload/")) ||
      (url.hostname === "ik.imagekit.io" && url.pathname.endsWith(".jpg"))) {
    e.respondWith(
      caches.match(e.request, { cacheName: IMAGE_CACHE }).then(
        (hit) =>
          hit ||
          fetch(e.request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(IMAGE_CACHE).then(async (c) => {
                await c.put(e.request, copy);
                const keys = await c.keys();
                // Cap the poster cache (~150 posters) so it never
                // grows without bound as more series are added.
                for (let i = 0; i < keys.length - 150; i++) await c.delete(keys[i]);
              });
            }
            return res;
          })
      )
    );
    return;
  }
  if (url.origin !== self.location.origin) return;
  // v54: media-proxy POSTERS cache-first, keyed by path only (the
  // exp/sig query rotates hourly; artwork is immutable). Proxy
  // videos are never cached — streaming/range stays live.
  if (url.pathname.startsWith("/api/media/") && url.pathname.endsWith(".jpg")) {
    const cacheKey = new Request(url.origin + url.pathname);
    e.respondWith(
      caches.match(cacheKey, { cacheName: IMAGE_CACHE }).then(
        (hit) =>
          hit ||
          fetch(e.request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(IMAGE_CACHE).then(async (c) => {
                await c.put(cacheKey, copy);
                const keys = await c.keys();
                for (let i = 0; i < keys.length - 150; i++) await c.delete(keys[i]);
              });
            }
            return res;
          })
      )
    );
    return;
  }
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) return;

  // HTML / navigation: always network-first, bypassing HTTP cache, so a
  // new deploy (new CSS/JS hashes) is picked up on the very next open.
  // Cached copy is only an offline fallback.
  if (e.request.mode === "navigate" || e.request.destination === "document") {
    e.respondWith(
      fetch(e.request, { cache: "no-store" })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then((c) => c.put("/", copy));
          }
          return res;
        })
        .catch(() => caches.match("/", { cacheName: PAGE_CACHE }))
    );
    return;
  }

  // Hashed Next.js build assets: immutable by name, cache-first is safe
  // and a new deploy references new hashes from the fresh HTML.
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(
      caches.match(e.request, { cacheName: STATIC_CACHE }).then(
        (hit) =>
          hit ||
          fetch(e.request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(e.request, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Posters + icons: cache-first (immutable artwork).
  if (url.pathname.startsWith("/posters/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(e.request, { cacheName: IMAGE_CACHE }).then(
        (hit) =>
          hit ||
          fetch(e.request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(IMAGE_CACHE).then((c) => c.put(e.request, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Everything else same-origin (manifest, ads.txt, RSC payloads, …):
  // network-first so nothing stale is ever served while online.
  e.respondWith(
    fetch(e.request, { cache: "no-store" }).catch(() => caches.match(e.request))
  );
});
