import fs from "fs"; import path from "path";
const DB = path.join(process.cwd(), "data", "db.json");
const KEYS = path.join(process.cwd(), "data", "supplier-keys.json");
// Product type is the live API shape. Products themselves are NEVER stored
// here — they come from supplier/catalog APIs on every sync (lib/catalog.ts).
export type Product = { id:string; name:string; description:string; category:string; priceCents:number; compareAtCents:number; costCents:number; stock:number; sku:string; imageUrl:string; rating:number; source:string; externalId?:string; active:boolean };
export type Order = { id:string; items:{id:string;name:string;qty:number;priceCents:number;source?:string;externalId?:string}[]; totalCents:number; payment:"cod"|"bank"; status:string; name:string; phone:string; address:string; city:string; coupon?:string; createdAt:string };
// Storage mein sirf zaroori data: orders, coupons, reviews, subscribers,
// chhoti sync history aur profit setting. No products, no categories.
export type DBShape = { orders:Order[]; coupons:{code:string;percent:number;active:boolean}[]; reviews:{productId:string;name:string;stars:number;text:string;createdAt:string}[]; subscribers:string[]; syncLogs:{supplier:string;message:string;at:string}[]; profitPercent:number };
const empty: DBShape = { orders:[], coupons:[], reviews:[], subscribers:[], syncLogs:[], profitPercent:25 };
function clean(raw:any): DBShape {
  // Purani db.json mein products/categories hon to yahan strip ho jate hain;
  // agli write par file se bhi hamesha ke liye nikal jate hain.
  return {
    orders: Array.isArray(raw?.orders) ? raw.orders : [],
    coupons: Array.isArray(raw?.coupons) ? raw.coupons : [],
    reviews: Array.isArray(raw?.reviews) ? raw.reviews : [],
    subscribers: Array.isArray(raw?.subscribers) ? raw.subscribers : [],
    syncLogs: Array.isArray(raw?.syncLogs) ? raw.syncLogs.slice(0,50) : [],
    profitPercent: Number.isFinite(raw?.profitPercent) ? raw.profitPercent : 25,
  };
}
export function readDB(): DBShape { try { return clean(JSON.parse(fs.readFileSync(DB,"utf8"))); } catch { return { ...structuredClone(empty), coupons:[{code:"WELCOME10",percent:10,active:true}] }; } }
export function writeDB(db:DBShape){ fs.mkdirSync(path.dirname(DB),{recursive:true}); fs.writeFileSync(DB, JSON.stringify(clean(db),null,1)); }
export function publicProduct(p:Product){ const {costCents,externalId,source,...rest}=p; return rest; }
export type SupplierKeys = Record<string,{apiKey?:string;appKey?:string;appSecret?:string;accessToken?:string;markupPercent?:number;autoPush?:boolean}>;
export function readKeys(): SupplierKeys { try { return JSON.parse(fs.readFileSync(KEYS,"utf8")); } catch { return {}; } }
export function writeKeys(k:SupplierKeys){ fs.mkdirSync(path.dirname(KEYS),{recursive:true}); fs.writeFileSync(KEYS, JSON.stringify(k,null,1), {mode:0o600}); }
export function isAdmin(req:Request){ const pw = process.env.ADMIN_PASSWORD; return !!pw && req.headers.get("x-admin-password")===pw; }
