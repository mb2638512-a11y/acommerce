// Museshop mein product seed nahi hota — products APIs se live aate hain.
// Ye sirf zaroori settings file (orders/coupons/profit 25%) tayyar karti hai
// aur purani product storage saaf kar deti hai. Zero kharcha.
import fs from "fs"; import path from "path";
const dbPath = path.join("data", "db.json");
let db = {}; try { db = JSON.parse(fs.readFileSync(dbPath, "utf8")); } catch {}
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
try { fs.unlinkSync(path.join("data", "catalog-cache.json")); } catch {}
console.log(`Museshop settings ready. Products live API se aayenge, storage products 0, profit ${clean.profitPercent}%`);
