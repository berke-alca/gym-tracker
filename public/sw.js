/*
 * IronLog Service Worker
 * ----------------------
 * Ziel: Die App startet und funktioniert auch bei kurzem Internetausfall.
 *
 *  - Statische Build-Dateien (/_next/static) -> Cache zuerst (sie ändern
 *    sich nie, der Dateiname enthält einen Hash).
 *  - Seiten (HTML) -> Netzwerk zuerst, bei Fehler die zuletzt gecachte
 *    Version, sonst eine Offline-Seite.
 *  - Supabase-Anfragen werden NICHT gecacht. Offline-Daten verwaltet die
 *    App selbst (IndexedDB + Outbox), damit nichts verloren geht.
 */
const VERSION = "ironlog-v1";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const ASSET_CACHE = `${VERSION}-assets`;

const PRECACHE_PAGES = ["/", "/training", "/training/live", "/verlauf", "/offline"];
const PRECACHE_ASSETS = ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const assets = await caches.open(ASSET_CACHE);
      await Promise.all(PRECACHE_ASSETS.map((u) => assets.add(u).catch(() => undefined)));
      const pages = await caches.open(PAGE_CACHE);
      await Promise.all(
        PRECACHE_PAGES.map(async (u) => {
          try {
            const res = await fetch(u, { credentials: "same-origin" });
            // Weiterleitungen (z. B. zum Login) nicht als Seite speichern
            if (res.ok && !res.redirected) await pages.put(u, res);
          } catch {
            /* offline während der Installation */
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

async function networkFirstPage(request) {
  const cache = await caches.open(PAGE_CACHE);
  const url = new URL(request.url);
  const key = url.pathname; // Query-Parameter ignorieren
  try {
    const res = await Promise.race([fetch(request), timeout(6000)]);
    if (res.ok && !res.redirected && res.type === "basic") {
      cache.put(key, res.clone());
    }
    return res;
  } catch {
    const cached = (await cache.match(key)) || (await cache.match(request, { ignoreSearch: true }));
    if (cached) return cached;
    // Dynamische Seiten (z. B. /verlauf/123) -> Offline-Seite
    return (await cache.match("/offline")) || new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((res) => {
      if (res.ok && res.type === "basic") cache.put(request, res.clone());
      return res;
    })
    .catch(() => undefined);
  return cached || (await network) || new Response("", { status: 504 });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase & Co. nicht anfassen
  if (url.pathname.startsWith("/auth/")) return; // Login-Links immer live

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
    return;
  }
  // RSC-Payloads bei Client-Navigation: Netzwerk, sonst Fehler -> Next.js lädt die Seite neu (dann greift der Seiten-Cache)
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;

  if (/\.(?:png|jpg|jpeg|svg|webp|ico|woff2?|webmanifest)$/.test(url.pathname) || url.pathname.startsWith("/_next/image")) {
    event.respondWith(staleWhileRevalidate(request));
  }
});
