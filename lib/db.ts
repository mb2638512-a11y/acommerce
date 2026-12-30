import fs from "fs"; import path from "path"; import crypto from "crypto";
const DB = path.join(process.cwd(), "data", "db.json");
const KEYS = path.join(process.cwd(), "data", "supplier-keys.json");
// Product type is the live API shape. Products themselves are NEVER stored
// here — they come from supplier/catalog APIs on every sync (lib/catalog.ts).
export type PriceSnapshot = { freightCents?:number; freightEstimated?:boolean; feeCents?:number; profitCents?:number; marginPercent?:number; originalCostCents?:number };
export type Product = PriceSnapshot & { id:string; name:string; description:string; category:string; priceCents:number; compareAtCents:number; costCents:number; stock:number; sku:string; imageUrl:string; images?:string[]; rating:number; soldCount?:number; deliveryDays?:string; freeDelivery?:boolean; skuId?:string; skuAttr?:string; variants?:(PriceSnapshot & {skuId?:string;skuAttr:string;label:string;priceCents:number;costCents:number;stock:number;imageUrl?:string})[]; specs?:{name:string;value:string}[]; brand?:string; videoUrl?:string; source:string; externalId?:string; active:boolean };
export type OrderItem = PriceSnapshot & {deliveryFeeCents?:number; deliveryFeeEstimated?:boolean; freeDelivery?:boolean; id:string;name:string;qty:number;priceCents:number;costCents?:number;source?:string;externalId?:string;skuId?:string;skuAttr?:string};
export type Order = { gift?:boolean; giftRecipient?:string; giftMessage?:string; giftHidePrices?:boolean; id:string; items:OrderItem[]; totalCents:number; payment:"card"|"bank"|"cod"|"paypal"|"twocheckout"; status:string; name:string; phone:string; address:string; city:string; country?:string; coupon?:string; note?:string; supplierOrderId?:string; trackingNumber?:string; trackingStatus?:string; freightCents?:number; subtotalCents?:number; discountCents?:number; deliveryFeeCents?:number; deliveryFeeEstimated?:boolean; paidAt?:string; adminNote?:string; supplierPaidAt?:string; createdAt:string };
// Storage mein sirf zaroori data: orders, coupons, reviews, subscribers,
// chhoti sync history aur profit setting. No products, no categories.
export type DBShape = { orders:Order[]; coupons:{code:string;percent:number;active:boolean}[]; reviews:{id?:string;productId:string;name:string;stars:number;text:string;createdAt:string;helpful?:number;verified?:boolean}[]; subscribers:string[]; syncLogs:{supplier:string;message:string;at:string}[]; profitPercent:number; settings?:any; featured?:any[]; questions?:any[] };
const empty: DBShape = { orders:[], coupons:[], reviews:[], subscribers:[], syncLogs:[], profitPercent:25 };
function clean(raw:any): DBShape {
  // Purani db.json mein products/categories hon to yahan strip ho jate hain;
  // agli write par file se bhi hamesha ke liye nikal jate hain.
  const pct = Number(raw?.profitPercent);
  return {
    orders: Array.isArray(raw?.orders) ? raw.orders.slice(0,5000) : [],
    coupons: Array.isArray(raw?.coupons) ? raw.coupons.slice(0,200) : [],
    reviews: Array.isArray(raw?.reviews) ? raw.reviews.slice(0,5000) : [],
    subscribers: Array.isArray(raw?.subscribers) ? raw.subscribers.slice(0,20000) : [],
    syncLogs: Array.isArray(raw?.syncLogs) ? raw.syncLogs.slice(0,50) : [],
    profitPercent: Number.isFinite(pct) ? Math.min(500, Math.max(0, pct)) : 25,
    settings: raw?.settings && typeof raw.settings==="object" ? raw.settings : undefined,
    featured: Array.isArray(raw?.featured) ? raw.featured.slice(0,50) : [],
    questions: Array.isArray(raw?.questions) ? raw.questions.slice(0,2000) : [],
  };
}
export function readDB(): DBShape { try { return clean(JSON.parse(fs.readFileSync(DB,"utf8"))); } catch { return { ...structuredClone(empty), coupons:[{code:"WELCOME10",percent:10,active:true}] }; } }
// Atomic write + owner-only permissions: orders mein customer PII hota hai,
// supplier keys secret hain — dono files kabhi world/group readable nahi.
function writePrivate(file:string, data:unknown){
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data,null,1), {mode:0o600});
  fs.renameSync(tmp, file);
  try { fs.chmodSync(file, 0o600); } catch {}
}
export function writeDB(db:DBShape){ try{ writePrivate(DB, clean(db)); }catch{ /* Cloudflare Workers: no persistent fs — orders/settings need D1/KV; never crash checkout */ } }
// Customer ko sirf qeemat: cost/freight/fee/munafa/original-cost internal
// hain, public jawab se hamesha strip (variants se bhi).
export function publicProduct(p:Product){
  const {costCents,externalId,source,variants,freightCents,freightEstimated,
    feeCents,profitCents,marginPercent,originalCostCents,...rest}=p;
  return {...rest, ...(variants?{variants:variants.map(
    ({costCents:_c,freightCents:_f,freightEstimated:_fe,feeCents:_fee,
      profitCents:_pr,marginPercent:_m,originalCostCents:_o,...v})=>v)}:{})}; }
export type SupplierKeys = Record<string,{apiKey?:string;appKey?:string;appSecret?:string;accessToken?:string;refreshToken?:string;trackingId?:string;markupPercent?:number;autoPush?:boolean}>;
export function readKeys(): SupplierKeys {
  let file:SupplierKeys={};
  try { const k=JSON.parse(fs.readFileSync(KEYS,"utf8")); if(k && typeof k==="object" && !Array.isArray(k)) file=k; } catch {}
  // Cloudflare Workers par fs persist nahi hota — wahan keys env secrets se
  // aati hain (dashboard: Workers > museshop > Settings > Variables and
  // Secrets). Env hamesha file par jeet-ta hai; values kabhi chat/GitHub nahi.
  const e=process.env; const env:SupplierKeys={};
  if(e.ALIEXPRESS_APP_KEY||e.ALIEXPRESS_APP_SECRET) env.aliexpress={
    appKey:e.ALIEXPRESS_APP_KEY, appSecret:e.ALIEXPRESS_APP_SECRET,
    accessToken:e.ALIEXPRESS_ACCESS_TOKEN, refreshToken:e.ALIEXPRESS_REFRESH_TOKEN, trackingId:e.ALIEXPRESS_TRACKING_ID};
  const out:SupplierKeys={...file};
  for(const s of Object.keys(env)) out[s]={...(file[s]||{}),...env[s],markupPercent:25};
  return out;
}
export function writeKeys(k:SupplierKeys){ try{ writePrivate(KEYS, k); }catch{ /* Workers: use env secrets */ } }
export function isAdmin(req:Request){
  const pw = process.env.ADMIN_PASSWORD;
  const given = req.headers.get("x-admin-password") || "";
  if(!pw || pw.length < 8 || !given) return false;
  // Constant-time compare (length leak ke baghair hash compare).
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(pw).digest();
  return crypto.timingSafeEqual(a,b);
}
export const cleanText = (v:unknown, max:number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,max);
