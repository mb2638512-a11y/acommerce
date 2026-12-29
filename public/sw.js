// Museshop service worker v2 — slow net ke liye:
// - Homepage shell stale-while-revalidate: dobara khulne par foran dikhe.
// - /api/products (list) + /api/home: cache-first, peeche fresh; offline par
//   cached products dikhte hain. Qeemat order par server dobara verify karta hai.
// - Product images runtime cache (cap ke sath), dobara download nahi.
// - Checkout/order/payment API kabhi cache nahi.
const SHELL = "museshop-shell-v2";
const DATA = "museshop-data-v2";
const IMG = "museshop-img-v2";
const KEEP = [SHELL, DATA, IMG];
const IMG_MAX = 120;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL)
    .then((c) => c.addAll(["/", "/offline", "/icon.svg"]).catch(() => {}))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
// Cache se foran, network se peeche update (stale-while-revalidate).
async function swr(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const network = fetch(request).then((res) => {
    if (res.ok) cache.put(request, res.clone());
    return res;
  }).catch(() => hit);
  return hit || network;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  // Product list/home data: cached pehle, fresh peeche. Detail (id=) live rehta hai.
  if (url.pathname === "/api/home" ||
      (url.pathname === "/api/products" && !url.searchParams.has("id"))) {
    e.respondWith(swr(e.request, DATA));
    return;
  }
  if (url.pathname.startsWith("/api/")) return;

  // Supplier images: ek dafa download, phir cache se.
  if (/aliexpress-media\.com$/.test(url.hostname)) {
    e.respondWith((async () => {
      const cache = await caches.open(IMG);
      const hit = await cache.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok || res.type === "opaque") {
        cache.put(e.request, res.clone()).then(() => trim(IMG, IMG_MAX));
      }
      return res;
    })());
    return;
  }

  if (e.request.mode === "navigate") {
    // Shell cache se foran, fresh HTML peeche; offline par cached/offline page.
    e.respondWith((async () => {
      const cache = await caches.open(SHELL);
      const hit = await cache.match(e.request) || await cache.match("/");
      const network = fetch(e.request).then((res) => {
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      }).catch(() => hit || cache.match("/offline"));
      return hit || network;
    })());
    return;
  }
  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg") {
    e.respondWith(swr(e.request, SHELL));
  }
});
