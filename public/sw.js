// Museshop service worker v4 — deploy ke baad purana HTML kabhi nahi:
// - Navigation NETWORK-FIRST: hamesha taza HTML (uske hashed CSS/JS ke sath).
//   Purana cached shell naye deploy ke baad gayab CSS mangta tha -> plain HTML.
//   Sirf offline/timeout par cached copy ya /offline.
// - /_next/static/ hashed assets cache-first (naam mein hash hai, badalte nahi),
//   purane version ke caches activate par saaf.
// - Data API (products list/home/categories/locale): NETWORK-FIRST —
//   qeemat/currency/delivery hamesha backend se fresh, purana cache rate
//   kabhi pehla jawab nahi. Sirf slow/offline (2.5s timeout) par cached
//   copy, aur network jawab cache update kar deta hai.
// - Product images runtime cache (cap ke sath).
// - Checkout/order/payment API kabhi cache nahi.
const VERSION = "v4";
const SHELL = `museshop-shell-${VERSION}`;
const DATA = `museshop-data-${VERSION}`;
const IMG = `museshop-img-${VERSION}`;
const KEEP = [SHELL, DATA, IMG];
const IMG_MAX = 120;
const NAV_TIMEOUT_MS = 3500;

self.addEventListener("install", (e) => {
  // Sirf offline page pehle se rakho; "/" ya koi HTML shell cache NAHI —
  // wahi purana shell deploy ke baad CSS-gayab wala masla banata tha.
  e.waitUntil(caches.open(SHELL)
    .then((c) => c.addAll(["/offline", "/icon.svg"]).catch(() => {}))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
// Data: network pehle (fresh qeemat), 2.5s se zyada lage ya offline ho
// to cached copy — slow net par store atka bhi nahi, purana rate aam
// halat mein dikhta bhi nahi.
async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const network = fetch(request).then((res) => {
    if (res.ok) cache.put(request, res.clone());
    return res;
  });
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 2500));
  const fresh = await Promise.race([network.catch(() => null), timeout]);
  if (fresh) return fresh;
  const hit = await cache.match(request);
  if (hit) { network.catch(() => {}); return hit; }
  return network;
}
// Navigation: network pehle (taza HTML + usi deploy ke assets), timeout/offline
// par is page ki aakhri copy, warna offline page. Copy sirf fallback hai,
// kabhi pehla jawab nahi — is liye purana shell naye assets se takrata nahi.
async function navigate(request) {
  const cache = await caches.open(SHELL);
  const network = fetch(request).then((res) => {
    if (res.ok) cache.put(request, res.clone());
    return res;
  });
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NAV_TIMEOUT_MS));
  const fresh = await Promise.race([network.catch(() => null), timeout]);
  if (fresh) return fresh;
  const hit = await cache.match(request);
  if (hit) { network.catch(() => {}); return hit; }
  try { return await network; }
  catch { return (await cache.match("/offline")) || Response.error(); }
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  // Product list/home data: cached pehle, fresh peeche. Detail (id=) live rehta hai.
  if (url.pathname === "/api/home" || url.pathname === "/api/categories" ||
      url.pathname === "/api/locale" ||
      (url.pathname === "/api/products" && !url.searchParams.has("id"))) {
    e.respondWith(networkFirst(e.request, DATA));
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
    e.respondWith(navigate(e.request));
    return;
  }
  // Hashed build assets: naam badla to naya file, purana cache activate par saaf.
  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg") {
    e.respondWith((async () => {
      const cache = await caches.open(SHELL);
      const hit = await cache.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    })());
  }
});
