const CACHE_NAME = "amin-crm-pwa-v5";
const APP_SHELL = [
  "/manifest.json",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
];

function isCacheableRemoteMedia(url) {
  if (
    url.hostname === "cdn.aminperfumes.in" ||
    url.hostname.endsWith(".workers.dev")
  ) {
    return url.pathname.startsWith("/amin-media/");
  }
  if (
    url.hostname.endsWith(".supabase.co") &&
    url.pathname.includes("/storage/v1/object/public/amin-media/")
  ) {
    return true;
  }
  return false;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.pathname.startsWith("/api/")) return;

  // Cache-first for remote product photos (Supabase Storage / Cloudflare CDN) & /images/*
  if (
    isCacheableRemoteMedia(url) ||
    (url.origin === self.location.origin && url.pathname.startsWith("/images/"))
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request, { ignoreSearch: false });
        if (cached) return cached;
        const res = await fetch(event.request);
        if (res && (res.ok || res.type === "opaque")) {
          cache.put(event.request, res.clone()).catch(() => undefined);
        }
        return res;
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (
          res.ok &&
          (url.pathname.startsWith("/_next/static/") ||
            APP_SHELL.includes(url.pathname))
        ) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
