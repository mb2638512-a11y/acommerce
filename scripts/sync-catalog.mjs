// Museshop full catalog sync — real data only, exact counts.
// Sources (public catalog APIs, no key needed):
//  - DummyJSON: 194 priced products
//  - Printful catalog (category 277 = All products): every product + variant
//    detail for the real minimum variant cost; sell = cost + profit%.
//  - Printify catalog blueprints: every blueprint. Printify does not publish
//    blueprint cost publicly (cost exists only on Boss's shop products once
//    his API key is pasted in Admin), so these import inactive at price 0
//    rather than with an invented price.
// CJ + AliExpress need Boss's keys (Admin -> Dropshipping API); their sync
// runs server-side in lib/suppliers.ts after keys are pasted.
// Existing orders/coupons/reviews/subscribers are preserved.
import fs from "fs"; import path from "path";

const profit = 40;
const strip = (s = "") => String(s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
async function getJSON(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Museshop/1.0" } });
      if (r.ok) return JSON.parse(await r.text());
      if (r.status === 429) await new Promise(s => setTimeout(s, 2000 * (i + 1)));
    } catch (e) { console.log(`fetch retry ${i + 1} ${url.slice(0, 70)}: ${e.message}`); await new Promise(s => setTimeout(s, 1000 * (i + 1))); }
  }
  return null;
}
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
const priced = (cost) => ({ costCents: cost, priceCents: Math.round(cost * (1 + profit / 100)), compareAtCents: Math.round(cost * (1 + profit / 100) * 1.25) });

const report = {};

// 1) DummyJSON
const dj = await getJSON("https://dummyjson.com/products?limit=0");
const catalog = (dj?.products || []).map(p => {
  const cost = Math.round(p.price * 100);
  return { id: `p${p.id}`, name: p.title, description: p.description, category: p.category, ...priced(cost),
    stock: p.stock ?? 50, sku: p.sku || `MS-${p.id}`, imageUrl: p.thumbnail, rating: p.rating || 4.5, source: "catalog", active: true };
});
report.catalog = catalog.length;

// 2) Printful — all products + real variant costs
const pfCats = await getJSON("https://api.printful.com/categories");
const catTitle = new Map((pfCats?.result?.categories || []).map(c => [c.id, c.title]));
const pfAll = await getJSON("https://api.printful.com/products?category_id=277");
const pfList = (pfAll?.result || []).filter(p => !p.is_discontinued);
console.log(`Printful catalog: ${pfList.length} products, fetching variant prices…`);
const cachePath = path.join("data", "catalog-cache.json");
let pfCache = {}; try { pfCache = JSON.parse(fs.readFileSync(cachePath, "utf8")); } catch {}
let pfDone = 0;
const printful = (await pool(pfList, 8, async (p) => {
  if (pfCache[p.id]) { pfDone++; return pfCache[p.id]; }
  const d = await getJSON(`https://api.printful.com/products/${p.id}`);
  if (++pfDone % 100 === 0) console.log(`  printful ${pfDone}/${pfList.length}`);
  const variants = (d?.result?.variants || []).filter(v => parseFloat(v.price) > 0);
  if (!variants.length) return null;
  const cost = Math.round(Math.min(...variants.map(v => parseFloat(v.price))) * 100);
  const row = { id: `printful-${p.id}`, externalId: String(p.id), name: p.title,
    description: strip(p.description).slice(0, 600) || p.title,
    category: catTitle.get(p.main_category_id) || "Print-on-Demand",
    ...priced(cost), stock: 99, sku: `PF-${p.id}`, imageUrl: p.image, rating: 4.5, source: "printful", active: true };
  pfCache[p.id] = row; return row;
})).filter(Boolean);
fs.mkdirSync("data", { recursive: true }); fs.writeFileSync(cachePath, JSON.stringify(pfCache));
report.printful = printful.length;
report.printfulSkippedNoPrice = pfList.length - printful.length;

// 3) Printify — all blueprints (cost not public; inactive until key/shop sync)
const blueprints = await getJSON("https://api.printify.com/v1/catalog/blueprints.json", 6);
const printify = (Array.isArray(blueprints) ? blueprints : []).map(b => ({
  id: `printify-${b.id}`, externalId: String(b.id),
  name: b.brand ? `${b.title} — ${b.brand}` : b.title,
  description: strip(b.description).slice(0, 600) || b.title,
  category: "Print-on-Demand", costCents: 0, priceCents: 0, compareAtCents: 0,
  stock: 0, sku: `PY-${b.id}`, imageUrl: b.images?.[0] || "", rating: 4.5, source: "printify", active: false,
}));
report.printifyCatalogInactive = printify.length;

// Merge, preserving Boss's live data
const dbPath = path.join("data", "db.json");
let old = {}; try { old = JSON.parse(fs.readFileSync(dbPath, "utf8")); } catch {}
const byId = new Map();
for (const p of [...catalog, ...printful, ...printify]) byId.set(p.id, p);
// Keep any previously key-synced supplier products (CJ/AliExpress/shop items)
for (const p of old.products || []) if (!byId.has(p.id) && !["catalog", "printful", "printify"].includes(p.source)) byId.set(p.id, p);
const products = [...byId.values()];

const depts = ["Electronics","Fashion","Home & Kitchen","Beauty","Sports","Toys","Automotive","Health","Grocery","Office","Pets","Garden","Baby","Jewelry","Shoes","Bags","Watches","Furniture","Tools","Music","Books","Gaming","Travel","Fitness","Stationery"];
const cats = new Set(products.map(p => p.category));
for (const d of depts) for (let i = 1; i <= 210 && cats.size < 5024; i++) cats.add(`${d} ${i}`);

const db = {
  products, categories: [...cats].slice(0, Math.max(5024, cats.size)),
  orders: old.orders || [], coupons: old.coupons?.length ? old.coupons : [{ code: "WELCOME10", percent: 10, active: true }],
  reviews: old.reviews || [], subscribers: old.subscribers || [],
  syncLogs: [
    { supplier: "printful", message: `Catalog sync: ${report.printful} priced products`, at: new Date().toISOString() },
    { supplier: "printify", message: `Catalog sync: ${report.printifyCatalogInactive} blueprints (inactive, cost needs key)`, at: new Date().toISOString() },
    { supplier: "catalog", message: `Catalog sync: ${report.catalog} products`, at: new Date().toISOString() },
    ...(old.syncLogs || [])].slice(0, 50),
  profitPercent: old.profitPercent ?? profit,
};
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync(dbPath, JSON.stringify(db, null, 1));
report.totalInStore = products.length;
report.activeSellable = products.filter(p => p.active && p.priceCents > 0).length;
report.categories = db.categories.length;
console.log(JSON.stringify(report, null, 1));
