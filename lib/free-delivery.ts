import type { Product } from "./db";
import { searchAliExpress, applyFreightCache } from "./catalog";
import { freightQuote } from "./ds";
import { getFreightBatch, saveFreight } from "./freight-cache";

// Free delivery page ka scan: candidates live search se aate hain, har
// candidate ka asal freight is mulk ke liye verify hota hai (pehle D1
// cache, phir real-time freight query). Sirf freight 0 walay dikhte
// hain — pata na ho ya fee ho to product is page par nahi aata.
// Scan budget bounded hai (time + candidates) taake supplier hammer
// na ho; jo verify ho jaye wo cache mein save, agli dafa foran.
export type FreeDeliveryResult = {
  products: Product[]; scanned: number; verifiedFree: number;
  nextOffset: number; hasMore: boolean; scanning: boolean;
  country: string;
};

const SORT_MAP: Record<string, string> = {
  featured: "", trending: "trending", rating: "rating",
  "price-asc": "price-asc", "price-desc": "price-desc", deals: "deals",
};

export async function scanFreeDelivery(opts: {
  q?: string; category?: string; sort?: string;
  limit?: number; offset?: number; country?: string;
}): Promise<FreeDeliveryResult> {
  const country = opts.country || "PK";
  const limit = Math.min(40, Math.max(1, opts.limit || 20));
  const offset = Math.max(0, opts.offset || 0);
  const keyword = (opts.q || opts.category || "phone accessories").slice(0, 200);
  const sort = SORT_MAP[opts.sort || "featured"] ?? "";
  const deadline = Date.now() + 9000;
  const maxScan = 150;
  const found: Product[] = [];
  const seen = new Set<string>();
  let scanned = 0;
  let exhausted = false;

  while (found.length < limit && scanned < maxScan && Date.now() < deadline) {
    const pos = offset + scanned;
    const page = Math.floor(pos / 50) + 1;
    const within = pos % 50;
    const res = await searchAliExpress(keyword, page, 50, sort, false, "", country)
      .catch(() => null);
    const candidates = (res?.products || []).slice(within);
    if (!candidates.length) { exhausted = true; break; }
    // Ek wave mein 12 candidates tak check karo.
    const wave = candidates.slice(0, Math.min(12, maxScan - scanned));
    scanned += wave.length;
    const cache = await getFreightBatch(
      wave.map(p => p.externalId || ""), country).catch(() => new Map());
    const checked = await Promise.all(wave.map(async p => {
      if (!p.externalId || seen.has(p.id)) return null;
      seen.add(p.id);
      // Row mein hi asal free shipping tha (list data se verify).
      if (p.freeDelivery) return p;
      const rec = cache.get(p.externalId);
      if (rec) return rec.freightCents === 0 ? p : null;
      if (Date.now() >= deadline) return null;
      const q = await freightQuote(p.externalId, 1, country, p.skuId)
        .catch(() => null);
      const priced = (q?.options || []).filter(o => o.freightCents != null)
        .sort((a, b) => (a.freightCents ?? 0) - (b.freightCents ?? 0));
      if (!priced.length) return null; // pata nahi = tag nahi, page par nahi
      const best = priced[0];
      await saveFreight({ productId: p.externalId, country,
        freightCents: best.freightCents!, service: best.service,
        minDays: best.minDays, maxDays: best.maxDays,
        source: "freight-query", checkedAt: Date.now() }).catch(() => {});
      return best.freightCents === 0 ? p : null;
    }));
    const freeOnes = checked.filter(Boolean) as Product[];
    // Qeemat asal freight (0) se dobara — estimate hata kar.
    const repriced = await applyFreightCache(freeOnes, country).catch(() => freeOnes);
    for (const p of repriced) {
      if (found.length >= limit) break;
      found.push({ ...p, freeDelivery: true });
    }
    if (candidates.length < 50 && within + wave.length >= candidates.length + within)
      { /* page khatam, agli page loop mein */ }
    if ((res?.total != null) && offset + scanned >= res.total) { exhausted = true; break; }
  }

  const disc = (p: Product) => p.compareAtCents > p.priceCents
    ? 1 - p.priceCents / p.compareAtCents : 0;
  if (opts.sort === "price-asc") found.sort((a, b) => a.priceCents - b.priceCents);
  else if (opts.sort === "price-desc") found.sort((a, b) => b.priceCents - a.priceCents);
  else if (opts.sort === "rating") found.sort((a, b) => b.rating - a.rating);
  else if (opts.sort === "deals") found.sort((a, b) => disc(b) - disc(a));
  else if (opts.sort === "trending")
    found.sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0));

  return { products: found, scanned, verifiedFree: found.length,
    nextOffset: offset + scanned, hasMore: !exhausted,
    scanning: !exhausted && found.length < limit, country };
}
