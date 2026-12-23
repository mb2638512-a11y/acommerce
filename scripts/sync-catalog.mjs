// Museshop live API check — products storage mein add NAHI hote.
// Ye script sirf APIs se counts verify karti hai aur purani product storage
// (db.json ke products/categories + catalog-cache.json) saaf karti hai.
// Asli catalog runtime par lib/catalog.ts APIs se live lata hai (RAM cache).
// Zero kharcha: DummyJSON + Printful + Printify public catalog APIs free hain.
import fs from "fs"; import path from "path";

async function getJSON(url) {
  try { const r = await fetch(url, { headers: { "User-Agent": "Museshop/1.0" } });
    return r.ok ? JSON.parse(await r.text()) : null; } catch { return null; }
}

// 1) Purani product storage cleanup — sirf zaroori data bachta hai.
const dbPath = path.join("data", "db.json");
let db = {};
try { db = JSON.parse(fs.readFileSync(dbPath, "utf8")); } catch {}
const removedProducts = Array.isArray(db.products) ? db.products.length : 0;
const removedCategories = Array.isArray(db.categories) ? db.categories.length : 0;
const clean = {
  orders: Array.isArray(db.orders) ? db.orders : [],
  coupons: Array.isArray(db.coupons) && db.coupons.length ? db.coupons : [{ code: "WELCOME10", percent: 10, active: true }],
  reviews: Array.isArray(db.reviews) ? db.reviews : [],
  subscribers: Array.isArray(db.subscribers) ? db.subscribers : [],
  syncLogs: Array.isArray(db.syncLogs) ? db.syncLogs.slice(0, 50) : [],
  profitPercent: Number.isFinite(db.profitPercent) ? db.profitPercent : 25,
};
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync(dbPath, JSON.stringify(clean, null, 1));
let removedCache = false;
try { fs.unlinkSync(path.join("data", "catalog-cache.json")); removedCache = true; } catch {}

// 2) Live API counts (kuch save nahi hota).
const [dj, pf, py] = await Promise.all([
  getJSON("https://dummyjson.com/products?limit=0"),
  getJSON("https://api.printful.com/products?category_id=277"),
  getJSON("https://api.printify.com/v1/catalog/blueprints.json"),
]);
const report = {
  live: true, storageProducts: 0, profitPercent: clean.profitPercent,
  removedFromStorage: { products: removedProducts, categories: removedCategories, catalogCacheFile: removedCache },
  sources: {
    catalog: dj?.products?.length ?? 0,
    printful: (pf?.result || []).filter(p => !p.is_discontinued).length,
    printifyBlueprints: Array.isArray(py) ? py.length : 0,
    cj: "Boss key ke baad live", aliexpress: "DS approval ke baad live",
  },
};
console.log(JSON.stringify(report, null, 1));
