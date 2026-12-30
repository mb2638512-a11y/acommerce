// Asal exchange rate (USD base) — display conversion ke liye.
// Source: open.er-api.com (free, key nahi, roz update, 160+ currencies).
// Rate cache 15 minute; fetch fail ho to purana rate "stale" label ke sath,
// rate kabhi mila hi na ho to null — UI phir USD dikhata hai, andaza rate
// kabhi nahi banta. Checkout hamesha USD base par hota hai.
export type FxRate = {
  currency: string;
  rate: number; // 1 USD = rate x local currency
  date: string; // rate ki tareekh (ISO)
  stale: boolean;
};

let cache: { rates: Record<string, number>; date: string; at: number } | null = null;
let inflight: Promise<void> | null = null;
const FRESH_MS = 15 * 60 * 1000; // 15 minute check (muft source roz update karta hai, naya rate aate hi pakad lega)

async function refresh(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const r = await fetch("https://open.er-api.com/v6/latest/USD", {
        headers: { "User-Agent": "Museshop/1.0" },
        signal: AbortSignal.timeout(6000),
      });
      const d: any = await r.json().catch(() => null);
      if (d?.result === "success" && d.rates && typeof d.rates === "object") {
        cache = {
          rates: d.rates,
          date: String(d.time_last_update_utc || new Date().toISOString()),
          at: Date.now(),
        };
      }
    } catch { /* purana cache chalega, stale label ke sath */ }
  })().finally(() => { inflight = null; });
  return inflight;
}

// Saari currencies ke rates ek sath: supplier row kisi bhi currency
// mein aaye (maslan PKR), usay USD mein badalne ke liye ye chahiye —
// visitor ke mulk ki currency se iska koi lena dena nahi.
export async function fxRates(): Promise<Record<string, number> | null> {
  if (!cache || Date.now() - cache.at > FRESH_MS) await refresh();
  return cache?.rates ?? null;
}

export async function fxRate(currency: string): Promise<FxRate | null> {
  const cur = String(currency || "USD").toUpperCase();
  if (cur === "USD")
    return { currency: "USD", rate: 1, date: new Date().toISOString(), stale: false };
  if (!cache || Date.now() - cache.at > FRESH_MS) await refresh();
  const rate = cache?.rates?.[cur];
  if (!rate || !Number.isFinite(rate) || rate <= 0) return null;
  return {
    currency: cur,
    rate,
    date: cache!.date,
    // 2 din se purana rate ho to UI par saaf label lagega.
    stale: Date.now() - new Date(cache!.date).getTime() > 2 * 24 * 60 * 60 * 1000,
  };
}
