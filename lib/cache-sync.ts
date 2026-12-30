// Organized cache sync (Boss): app khulte hi fresh data background
// mein, purana replace/remove. Har millisecond update mumkin nahi
// aur battery/data barbaad hoga — seconds mein fresh sync, throttle
// ke sath: load, tab wapas (visibility/focus), online honay par.
export const FRESH_SYNC_EVENT = "ms:fresh-sync";
const THROTTLE_MS = 30_000;
let lastSync = 0;
let started = false;

// localStorage feed/home cache organized: 1 din se purana delete,
// sirf taaza 8 feed entries (LRU), baaki saaf.
export function pruneLocalCache() {
  try {
    const now = Date.now();
    const feeds: { k: string; at: number }[] = [];
    for (const k of Object.keys(localStorage)) {
      if (k === "ms-home" || k.startsWith("ms-feed:")) {
        let at = 0;
        try { at = JSON.parse(localStorage.getItem(k) || "null")?.at || 0; } catch {}
        if (!at || now - at > 86_400_000) localStorage.removeItem(k);
        else if (k.startsWith("ms-feed:")) feeds.push({ k, at });
      }
    }
    feeds.sort((a, b) => b.at - a.at).slice(8)
      .forEach(({ k }) => localStorage.removeItem(k));
  } catch {}
}

export function requestFreshSync(force = false) {
  const now = Date.now();
  if (!force && now - lastSync < THROTTLE_MS) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  lastSync = now;
  pruneLocalCache();
  // Service worker ko bolo: data caches fresh la kar purana replace.
  try {
    navigator.serviceWorker?.controller?.postMessage("SYNC_NOW");
  } catch {}
  // Page ko bolo: fresh data la kar UI badlo (rate/stock naya).
  try { window.dispatchEvent(new Event(FRESH_SYNC_EVENT)); } catch {}
}

export function startCacheSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  pruneLocalCache();
  // App khula: foran fresh sync background mein.
  requestFreshSync(true);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") requestFreshSync();
  });
  window.addEventListener("focus", () => requestFreshSync());
  window.addEventListener("online", () => requestFreshSync(true));
}
