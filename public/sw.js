// SehatSaarthi PWA Service Worker (v3)
// Caches the app shell, core module routes, static JSON APIs, ML model artifacts,
// and Next.js static bundles so Cost Estimator, Hospital List, Assistant rules,
// Health Library, and My Plan continue to work offline or on slow Tier 2/3 networks.
const CACHE_NAME = "sehatsaarthi-pwa-v3";

const CORE_ROUTES = [
  "/",
  "/assistant",
  "/cost",
  "/find-care",
  "/compare",
  "/insights",
  "/appointments",
  "/health",
  "/scan",
  "/trust",
  "/demo",
  "/tools",
];

const STATIC_ASSETS = [
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/model/cost_model.json",
  "/model/metrics.json",
  "/model/triage_phone.json",
  "/api/treatments",
  "/api/hospitals",
  "/api/factors",
  "/api/conditions",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        [...CORE_ROUTES, ...STATIC_ASSETS].map((url) =>
          cache.add(new Request(url, { cache: "reload" }))
        )
      );
      try {
        const res = await fetch("/api/conditions");
        if (res.ok) {
          const payload = await res.json();
          if (Array.isArray(payload.conditions)) {
            await Promise.allSettled(
              payload.conditions
                .slice(0, 45)
                .map((c) => cache.add(`/health/${c.slug}`))
            );
          }
        }
      } catch {
        // Offline / slow network fallback: pages cache dynamically on visit
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // 1. Static Next.js chunks, icons, manifest, ML model JSON -> Stale-While-Revalidate
  const isImmutableOrModel =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/model/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.json" ||
    url.pathname === "/pdf.worker.min.mjs";

  if (isImmutableOrModel) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        const fetchPromise = fetch(event.request)
          .then((networkRes) => {
            if (networkRes && networkRes.ok) {
              cache.put(event.request, networkRes.clone());
            }
            return networkRes;
          })
          // Offline: an older copy of the same file is better than none.
          .catch(async () => cached ?? (await cache.match(event.request, { ignoreSearch: true })) ?? Response.error());
        return cached || fetchPromise;
      })
    );
    return;
  }

  // 2. HTML navigations & GET JSON APIs -> Network-First with Cache Fallback (strips search fallback for clean offline routes)
  const isNavigation = event.request.mode === "navigate";
  const isJsonApi = url.pathname.startsWith("/api/");

  if (isNavigation || isJsonApi) {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkRes;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const exact = await cache.match(event.request);
          if (exact) return exact;
          // Match pathname without query parameters so /hospitals?treatment=... or /cost?treatment=... still renders offline
          const byPath = await cache.match(url.pathname);
          if (byPath) return byPath;
          if (isNavigation) {
            const home = await cache.match("/");
            if (home) return home;
          }
          return new Response(
            JSON.stringify({ offline: true, error: "Offline and not yet cached." }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" },
            }
          );
        })
    );
  }
});
