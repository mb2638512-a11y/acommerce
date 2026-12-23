// Museshop — sirf AliExpress. Products storage mein add NAHI hote.
// Ye script sirf purani product storage saaf karti hai. Asli catalog
// runtime par lib/catalog.ts AliExpress API se live lata hai (page-by-page).
import fs from "fs"; import path from "path";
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
console.log(JSON.stringify({ live:true, supplier:"aliexpress-only", storageProducts:0,
  profitPercent:clean.profitPercent,
  removedFromStorage:{ products:removedProducts, categories:removedCategories, catalogCacheFile:removedCache },
  note:"AliExpress keys Cloudflare secrets mein paste karne par 111M+ catalog live page-by-page aayega" }, null, 1));
