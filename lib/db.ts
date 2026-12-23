import fs from "fs"; import path from "path";
const DB = path.join(process.cwd(), "data", "db.json");
const KEYS = path.join(process.cwd(), "data", "supplier-keys.json");
export type Product = { id:string; name:string; description:string; category:string; priceCents:number; compareAtCents:number; costCents:number; stock:number; sku:string; imageUrl:string; rating:number; source:string; externalId?:string; active:boolean };
export type Order = { id:string; items:{id:string;name:string;qty:number;priceCents:number}[]; totalCents:number; payment:"cod"|"bank"; status:string; name:string; phone:string; address:string; city:string; coupon?:string; createdAt:string };
export type DBShape = { products:Product[]; categories:string[]; orders:Order[]; coupons:{code:string;percent:number;active:boolean}[]; reviews:{productId:string;name:string;stars:number;text:string;createdAt:string}[]; subscribers:string[]; syncLogs:{supplier:string;message:string;at:string}[]; profitPercent:number };
const empty: DBShape = { products:[], categories:[], orders:[], coupons:[], reviews:[], subscribers:[], syncLogs:[], profitPercent:40 };
export function readDB(): DBShape { try { return { ...empty, ...JSON.parse(fs.readFileSync(DB,"utf8")) }; } catch { return structuredClone(empty); } }
export function writeDB(db:DBShape){ fs.mkdirSync(path.dirname(DB),{recursive:true}); fs.writeFileSync(DB, JSON.stringify(db,null,1)); }
export function publicProduct(p:Product){ const {costCents,externalId,source,...rest}=p; return rest; }
export type SupplierKeys = Record<string,{apiKey?:string;appKey?:string;appSecret?:string;accessToken?:string;markupPercent?:number;autoPush?:boolean}>;
export function readKeys(): SupplierKeys { try { return JSON.parse(fs.readFileSync(KEYS,"utf8")); } catch { return {}; } }
export function writeKeys(k:SupplierKeys){ fs.mkdirSync(path.dirname(KEYS),{recursive:true}); fs.writeFileSync(KEYS, JSON.stringify(k,null,1), {mode:0o600}); }
export function isAdmin(req:Request){ const pw = process.env.ADMIN_PASSWORD; return !!pw && req.headers.get("x-admin-password")===pw; }
