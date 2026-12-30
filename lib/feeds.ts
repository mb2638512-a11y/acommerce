// Products list + home sections ke producer — route aur cron warm dono
// yahi use karte hain, taake cache mein wahi jawab jaye jo user mangta hai.
import { publicProduct, readDB } from "./db";
import { searchLiveCatalog, getAliCategories } from "./catalog";
import { warmCache } from "./d1-cache";
import { countryInfo } from "./countries";
import { scanFreeDelivery } from "./free-delivery";
import { fxRate } from "./fx";

// Jawab ke sath mulk/currency/rate meta: frontend display isi rate se
// karta hai, rate purana ho to stale label saaf dikhta hai.
export async function localeMeta(country?: string) {
  const info = countryInfo(country);
  const fx = await fxRate(info.currency).catch(() => null);
  return { country: info.code, countryName: info.name, currency: info.currency,
    baseCurrency: "USD", rate: fx?.rate ?? null, rateDate: fx?.date ?? null,
    rateStale: fx?.stale ?? false, deliveryChargeCents: null };
}

const slim = (p: any) => {
  const { description, stock, sku, active, ...rest } = publicProduct(p) as any;
  // Payload halka: khaali/null field wire par nahi jata.
  for (const k of Object.keys(rest)) if (rest[k] == null || rest[k] === "") delete rest[k];
  return rest;
};

export type ListParams = {
  q?: string; category?: string; categoryId?: string; sort?: string;
  minRating?: number; maxPrice?: number; minPrice?: number;
  minDiscount?: number; maxDiscount?: number; limit?: number; offset?: number;
  freeDelivery?: boolean;
  country?: string;
};

export async function produceProductsList(params: ListParams) {
  // Free delivery filter: sirf asal freight 0 verify walay (scan bounded),
  // baaki filters usi asal data par. Jhoota tag kabhi nahi.
  if (params.freeDelivery) {
    const [scan, locale] = await Promise.all([
      scanFreeDelivery({ q: params.q || params.category || "",
        sort: params.sort || "featured", limit: params.limit || 20,
        offset: params.offset || 0, country: params.country || "PK" }),
      localeMeta(params.country)]);
    const disc = (p: any) => p.compareAtCents > p.priceCents
      ? Math.round((1 - p.priceCents / p.compareAtCents) * 100) : 0;
    const products = scan.products.filter((p: any) =>
      (!params.minRating || (p.rating || 0) >= params.minRating) &&
      (!params.maxPrice || p.priceCents <= params.maxPrice * 100) &&
      (!params.minPrice || p.priceCents >= params.minPrice * 100) &&
      (!params.minDiscount || disc(p) >= params.minDiscount));
    return { cacheable: products.length > 0,
      body: { products: products.map(slim), total: 0, hasMore: scan.hasMore,
        nextOffset: scan.nextOffset, freeDeliveryOnly: true,
        live: true, storageProducts: 0, locale } };
  }
  const [result, locale] = await Promise.all([searchLiveCatalog({
    q: params.q || "", category: params.category || "",
    categoryId: params.categoryId || "", sort: params.sort || "featured",
    minRating: params.minRating || 0, maxPrice: params.maxPrice || 0,
    minPrice: params.minPrice || 0, minDiscount: params.minDiscount || 0,
    maxDiscount: params.maxDiscount || 0,
    limit: params.limit || 48, offset: params.offset || 0,
    country: params.country || "PK",
  }), localeMeta(params.country)]);
  // List payload halka: description/sku/stock card ko nahi chahiye.
  const { sources: _s, ...slimResult } = result as any;
  return {
    cacheable: result.products.length > 0,
    body: { ...slimResult, products: result.products.map(slim), live: true, storageProducts: 0,
      locale },
  };
}

export async function produceHome(country = "PK") {
  const [deals, cats] = await Promise.all([
    searchLiveCatalog({ sort: "discount", minDiscount: 1, limit: 24, offset: 0, country }).catch(() => null),
    getAliCategories(0).catch(() => null),
  ]);
  const discOf = (p: any) => p.compareAtCents > p.priceCents
    ? Math.round((1 - p.priceCents / p.compareAtCents) * 100) : 0;
  // Flash sale sirf asal discount, sab se bara discount pehle, duplicate nahi.
  const flashSeen = new Set<string>();
  const flash = (deals?.products || [])
    .filter(p => discOf(p) >= 5 && !flashSeen.has(p.id) && flashSeen.add(p.id))
    .sort((a, b) => discOf(b) - discOf(a)).slice(0, 16);
  const seenCat = new Set<string>();
  const topCats = (cats?.categories || [])
    .filter(c => c.parentId === "0" || c.parentId === "")
    .filter(c => { const k = String(c.name || "").trim().toLowerCase().replace(/\s+/g, " ");
      if (!k || seenCat.has(k)) return false; seenCat.add(k); return true; })
    .slice(0, 16);
  const banners = flash.slice(0, 5).map(p => ({
    title: p.category, imageUrl: p.imageUrl, category: p.category,
    discount: Math.round((1 - p.priceCents / p.compareAtCents) * 100),
  }));
  const coupons = readDB().coupons.filter(c => c.active && c.code && c.percent > 0)
    .map(c => ({ code: c.code, percent: Math.min(90, c.percent) }));
  const body = {
    flash: flash.map(slim), banners,
    // Category card par asal product image: deals products mein usi
    // category ka product mile to usi ki tasveer, warna image nahi
    // (frontend icon dikhayega — jhooti/stock image kabhi nahi).
    categories: topCats.map(c => {
      const words = String(c.name).toLowerCase().split(/[^a-z]+/).filter(w => w.length > 3);
      const match = (deals?.products || []).find(p => p.imageUrl && p.category &&
        words.some(w => String(p.category).toLowerCase().includes(w)));
      return { id: c.id, name: c.name, ...(match ? { imageUrl: match.imageUrl } : {}) };
    }), coupons,
    locale: await localeMeta(country),
  };
  return { body, cacheable: flash.length > 0 };
}

// Automation cron: popular feeds pehle se refresh, taake user aaye to
// D1 cache taaza mile, supplier ka intezar hi na ho. List auto-sync.
const POPULAR_KEYWORDS = ["hoodie", "t-shirt", "mug", "watch", "bag", "phone", "earbuds", "shoes"];

export async function warmPopularFeeds(): Promise<{ warmed: number; failed: number }> {
  const jobs: { path: string; produce: () => Promise<any> }[] = [
    { path: "/api/home", produce: produceHome },
    // Homepage feed tabs (frontend pehla page limit=10 bhejta hai)
    { path: "/api/products?limit=10", produce: () => produceProductsList({ limit: 10 }) },
    { path: "/api/products?limit=10&sort=new", produce: () => produceProductsList({ limit: 10, sort: "new" }) },
    { path: "/api/products?limit=10&minDiscount=1&sort=discount", produce: () => produceProductsList({ limit: 10, sort: "discount", minDiscount: 1 }) },
    { path: "/api/products?limit=10&minRating=4.5&sort=trending", produce: () => produceProductsList({ limit: 10, sort: "trending", minRating: 4.5 }) },
    { path: "/api/products?limit=10&sort=rating", produce: () => produceProductsList({ limit: 10, sort: "rating" }) },
    { path: "/api/products?limit=10&maxPrice=5", produce: () => produceProductsList({ limit: 10, maxPrice: 5 }) },
    { path: "/api/products?limit=10&maxPrice=10", produce: () => produceProductsList({ limit: 10, maxPrice: 10 }) },
    // Aam searches
    ...POPULAR_KEYWORDS.map(q => ({
      path: `/api/products?limit=10&q=${encodeURIComponent(q)}`,
      produce: () => produceProductsList({ limit: 10, q }),
    })),
  ];
  // Top categories ke feed bhi
  try {
    const cats = await getAliCategories(0).catch(() => null);
    const top = (cats?.categories || [])
      .filter(c => c.parentId === "0" || c.parentId === "").slice(0, 8);
    for (const c of top) jobs.push({
      path: `/api/products?category=${encodeURIComponent(c.name)}&limit=10`,
      produce: () => produceProductsList({ limit: 10, category: c.name }),
    });
  } catch { /* categories na milein to baaki warm chalta rahe */ }

  let warmed = 0, failed = 0;
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (queue.length) {
      const job = queue.shift()!;
      (await warmCache(job.path, job.produce)) ? warmed++ : failed++;
    }
  }));
  return { warmed, failed };
}
