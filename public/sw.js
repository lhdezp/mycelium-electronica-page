const CACHE_VERSION = "mycelium-v7";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const PAGE_CACHE = `${CACHE_VERSION}-pages`;
const IMAGE_CACHE = `${CACHE_VERSION}-images`;
const OFFLINE_URL = "/offline";

const PRECACHE = [
  "/",
  "/carrito",
  OFFLINE_URL,
  "/logo.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGE_CACHE)
      .then((cache) =>
        // Precache each URL independently: a single failing page (for example
        // when the database is temporarily down) must not abort the install.
        Promise.allSettled(PRECACHE.map((url) => cache.add(url))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(CACHE_VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);

  return cached || (await network) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Product images from Cloudinary: keep the catalog usable offline.
  if (url.hostname === "res.cloudinary.com") {
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE));
    return;
  }

  if (url.origin !== self.location.origin) return;
  // The offline workspace is intentionally cacheable so ADMIN and WORKER can
  // keep operating after a reload without network. Other admin routes stay
  // online-only: they need an authenticated server render.
  const isOfflineWorkspace = url.pathname === "/admin/offline";
  if (url.pathname.startsWith("/admin") && !isOfflineWorkspace) return;
  if (url.pathname.startsWith("/serwist") || url.pathname.startsWith("/_next/webpack")) return;

  // Public catalog JSON: network-first with cached fallback for offline.
  if (url.pathname === "/api/catalog") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(PAGE_CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return (
            cached ||
            new Response(JSON.stringify({ categories: [], items: [], featured: [] }), {
              headers: { "Content-Type": "application/json" },
            })
          );
        }),
    );
    return;
  }

  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Never cache a login redirect under an admin URL.
          if (response.ok && !response.redirected) {
            const copy = response.clone();
            caches.open(PAGE_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return caches.match(OFFLINE_URL);
        }),
    );
    return;
  }

  // Only images and fonts. Build assets under /_next/static (JS, CSS) are left
  // to the browser: caching them here keeps old chunks alive after a deploy,
  // and those chunks reference Server Action IDs from the previous build.
  if (
    url.pathname.startsWith("/_next/image") ||
    /\.(?:svg|png|jpe?g|webp|avif|gif|ico|woff2?)$/.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});
