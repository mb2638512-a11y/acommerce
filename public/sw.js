// Museshop service worker v8 (app 1.1.0) — organized cache system (Boss order):
// Har data type ka ALAG cache, har ek ki apni expiry + size hadd.
// App khulte hi cached foran dikhta hai, fresh seconds mein peeche
// sync ho kar purani entry REPLACE kar deta hai. Expired entry khud
// delete. Naya version aate hi purane saaray cache delete, sirf
// current version ke cache rehte hain.
// - Navigation NETWORK-FIRST (taza HTML + usi deploy ke assets),
//   timeout/offline par cached copy ya /offline.
// - Checkout/order/payment API kabhi cache nahi.
const VERSION = "v8";
const CACHES = {
  shell:      { name: `museshop-shell-${VERSION}`,      max: 60,  hardMs: 7 * 86_400_000 },
  products:   { name: `museshop-products-${VERSION}`,   max: 80,  softMs: 30_000,      hardMs: 6 * 3_600_000 },
  categories: { name: `museshop-categories-${VERSION}`, max: 20,  softMs: 300_000,     hardMs: 86_400_000 },
  locale:     { name: `museshop-locale-${VERSION}`,     max: 10,  softMs: 60_000,      hardMs: 86_400_000 },
  images:     { name: `museshop-images-${VERSION}`,     max: 150, hardMs: 30 * 86_400_000 },
};
const KEEP = Object.values(CACHES).map((c) => c.name);
const NAV_TIMEOUT_MS = 1500;
const STAMP = "x-ms-cached-at";

self.addEventListener("install", (e) => {
  // Naya version khud activate nahi hota: pehle user ko update patti
  // dikhti hai, wo Update dabaye to SKIP_WAITING se activate + reload.
  // Pehli dafa install par koi purana controller nahi, khud chal jata hai.
  e.waitUntil(caches.open(CACHES.shell.name)
    .then((c) => c.addAll(["/offline", "/icon.svg"]).catch(() => {})));
});
self.addEventListener("activate", (e) => {
  // Naya version: purane saaray cache delete, sirf current organized set.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
    .then(() => pruneAll())
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
  // App khula / tab wapas / online: saaray data cache fresh sync,
  // purani entries replace, expired delete.
  if (e.data === "SYNC_NOW") e.waitUntil(syncDataCaches());
});

// Jawab par waqt ki mohar taake expiry asal umar se lage.
async function stamped(res) {
  if (!res.ok || res.type === "opaque") return res;
  const headers = new Headers(res.headers);
  headers.set(STAMP, String(Date.now()));
  return new Response(await res.clone().arrayBuffer(),
    { status: res.status, statusText: res.statusText, headers });
}
function ageMs(res) {
  const at = Number(res.headers.get(STAMP) || 0);
  return at ? Date.now() - at : 0; // bina mohar wali purani entry: trim hadd se saaf hogi
}
// Size hadd: sab se purani entries pehle saaf (LRU jaisa).
async function trim(cfg) {
  const cache = await caches.open(cfg.name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - cfg.max; i++) await cache.delete(keys[i]);
}
async function pruneCache(cfg) {
  const cache = await caches.open(cfg.name);
  for (const req of await cache.keys()) {
    const hit = await cache.match(req);
    if (!hit || ageMs(hit) > cfg.hardMs) await cache.delete(req);
  }
  await trim(cfg);
}
async function pruneAll() {
  for (const cfg of Object.values(CACHES)) await pruneCache(cfg).catch(() => {});
}
// Fresh la kar purani entry replace; fail ho to purani rehne do
// (hard expiry guzar chuki ho to delete — purana rate na dikhe).
async function revalidate(request, cfg) {
  const cache = await caches.open(cfg.name);
  try {
    const res = await fetch(request);
    // Seed snapshot cache nahi: asal jawab aate hi wahi mile.
    if (res.ok && !res.headers.get("x-ms-seed")) { await cache.put(request, await stamped(res)); await trim(cfg); }
    return res;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit && ageMs(hit) > cfg.hardMs) await cache.delete(request);
    throw err;
  }
}
async function syncDataCaches() {
  for (const key of ["products", "categories", "locale"]) {
    const cfg = CACHES[key];
    const cache = await caches.open(cfg.name);
    const keys = await cache.keys();
    // Ek sath saari nahi — battery/data barbaad na ho, batch mein.
    for (let i = 0; i < keys.length; i += 4) {
      await Promise.all(keys.slice(i, i + 4).map((req) =>
        revalidate(req, cfg).catch(() => {})));
    }
    await pruneCache(cfg).catch(() => {});
  }
}
// Cached FORAN, soft expiry guzri ho to fresh peeche sync aur UI
// agli call par naya; hard expiry guzri entry kabhi serve nahi.
async function organized(request, cfg) {
  const cache = await caches.open(cfg.name);
  const hit = await cache.match(request);
  if (hit && ageMs(hit) <= cfg.hardMs) {
    if (ageMs(hit) > (cfg.softMs ?? 0)) revalidate(request, cfg).catch(() => {});
    return hit;
  }
  if (hit) await cache.delete(request);
  try { return await revalidate(request, cfg); }
  catch { return hit || Response.error(); }
}
async function navigate(request) {
  const cache = await caches.open(CACHES.shell.name);
  const network = fetch(request).then(async (res) => {
    if (res.ok) cache.put(request, await stamped(res.clone()));
    return res;
  });
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NAV_TIMEOUT_MS));
  const fresh = await Promise.race([network.catch(() => null), timeout]);
  if (fresh) return fresh;
  const hit = await cache.match(request);
  if (hit && ageMs(hit) <= CACHES.shell.hardMs) { network.catch(() => {}); return hit; }
  try { return await network; }
  catch { return (await cache.match("/offline")) || Response.error(); }
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  if (url.pathname === "/api/locale") {
    e.respondWith(organized(e.request, CACHES.locale)); return;
  }
  if (url.pathname === "/api/categories") {
    e.respondWith(organized(e.request, CACHES.categories)); return;
  }
  if (url.pathname === "/api/home" ||
      (url.pathname === "/api/products" && !url.searchParams.has("id"))) {
    e.respondWith(organized(e.request, CACHES.products)); return;
  }
  if (url.pathname.startsWith("/api/")) return;

  if (/aliexpress-media\.com$/.test(url.hostname)) {
    e.respondWith(organized(e.request, CACHES.images)); return;
  }
  if (e.request.mode === "navigate") {
    e.respondWith(navigate(e.request)); return;
  }
  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg") {
    e.respondWith(organized(e.request, CACHES.shell));
  }
});
