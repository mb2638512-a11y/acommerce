import crypto from "crypto";
import { readDB, readKeys, type Product } from "./db";

// Museshop — sirf AliExpress. Printful/Printify/CJ/DummyJSON hata diye gaye.
// 111M+ catalog kabhi storage/RAM mein sync nahi hota: search/feed page par
// server-side live AliExpress API se sirf wahi page (max 50) aata hai,
// Boss ka 25% munafa lag kar. Sirf recent pages ka chhota RAM cache hai.
// Keys Boss Cloudflare secrets/Admin mein paste karega — chat/GitHub kabhi nahi.

export type SourceStatus = { supplier:string; connected:boolean; products:number; priced:number; remoteTotal?:number|null; detail?:string; error?:string };
export type LiveCatalog = { products:Product[]; sources:SourceStatus[]; syncedAt:string; profitPercent:number; fromCache:boolean; remoteTotal:number|null };
export type RemotePage = { products:Product[]; total:number|null; status:SourceStatus };

export const ALI_CATEGORIES = ["Electronics","Phones & Accessories","Fashion","Home & Garden","Beauty & Health","Sports & Outdoors","Toys & Hobbies","Automotive","Jewelry & Watches","Bags & Shoes"];

const pageCache = new Map<string,{at:number;data:RemotePage}>();
export const AUTO_SYNC = { productPageSeconds: 60, categoriesSeconds: 15*60, frontendSeconds: 60 } as const;
const PAGE_TTL = AUTO_SYNC.productPageSeconds*1000, PAGE_CACHE_MAX = 60;
const CATEGORY_TTL = AUTO_SYNC.categoriesSeconds*1000;
let lastStatus: SourceStatus = {supplier:"aliexpress",connected:false,products:0,priced:0,error:"AliExpress keys not saved yet"};
let lastSyncedAt: string|null = null;

export function clearCatalogCache(){ pageCache.clear(); }
export function catalogCacheStatus(){
  let products=0; for(const {data} of pageCache.values()) products+=data.products.length;
  return { syncedAt:lastSyncedAt, products, autoSync:AUTO_SYNC };
}

async function getJSON(url:string, tries=2){
  for(let i=0;i<tries;i++){
    try{
      const r=await fetch(url,{headers:{"User-Agent":"Museshop/1.0"},cache:"no-store",signal:AbortSignal.timeout(15_000)});
      const t=await r.text(); let d:any; try{d=JSON.parse(t)}catch{d=null}
      if(r.ok) return {ok:true,status:r.status,data:d};
      if(r.status===429){ await new Promise(s=>setTimeout(s,1500*(i+1))); continue; }
      return {ok:false,status:r.status,data:d};
    }catch{ await new Promise(s=>setTimeout(s,800*(i+1))); }
  }
  return {ok:false,status:0,data:null};
}

function pricer(){
  const markup=readDB().profitPercent; // Boss ka 25% — global source of truth
  return (costCents:number)=>{ const priceCents=costCents>0?Math.round(costCents*(1+markup/100)):0;
    return { costCents, priceCents, compareAtCents:priceCents>0?Math.round(priceCents*1.25):0 }; };
}
const moneyCents=(v:any)=>{ const n=parseFloat(String(v??"").replace(/[^0-9.]/g,"")); return Number.isFinite(n)?Math.round(n*100):0; };
function aliRow(p:any, category="AliExpress"):Product{
  const price=pricer();
  const id=String(p.product_id);
  return { id:`aliexpress-${id}`, name:p.product_title||"AliExpress product",
    description:p.product_title||"AliExpress product", category,
    ...price(moneyCents(p.sale_price)), stock:99, sku:`ALI-${id}`,
    imageUrl:p.product_main_image_url||"", rating:parseFloat(p.evaluate_rate)||4.5,
    source:"aliexpress", externalId:id, active:true };
}
function aliSign(params:Record<string,string>,secret:string){
  const base=Object.keys(params).sort().map(x=>x+params[x]).join("");
  return crypto.createHash("md5").update(secret+base+secret).digest("hex").toUpperCase();
}
async function aliCall(method:string, extra:Record<string,string>){
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret) return null;
  const params:Record<string,string>={method,app_key:k.appKey,
    timestamp:new Date().toISOString().slice(0,19).replace("T"," "),format:"json",v:"2.0",sign_method:"md5",
    target_currency:"USD",target_language:"EN",ship_to_country:"PK",
    fields:"product_id,product_title,sale_price,original_price,product_main_image_url,evaluate_rate,lastest_volume",
    ...(k.trackingId?{tracking_id:k.trackingId}:{}),...(k.accessToken?{session:k.accessToken}:{}),...extra};
  params.sign=aliSign(params,k.appSecret);
  return getJSON("https://api-sg.aliexpress.com/sync?"+new URLSearchParams(params));
}

export async function searchAliExpress(q:string,page:number,size:number,sort="",fallback=false,categoryId=""):Promise<RemotePage>{
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret){
    lastStatus={supplier:"aliexpress",connected:false,products:0,priced:0,
      error:"AliExpress App Key/Secret not saved — Boss Cloudflare secrets mein paste karein"};
    return {products:[],total:null,status:lastStatus};
  }
  const key=`ali|${q}|${page}|${size}|${sort}|${fallback}|${categoryId}`;
  const hit=pageCache.get(key);
  if(hit && Date.now()-hit.at<PAGE_TTL) return hit.data;
  const feed=!q&&!categoryId&&!fallback;
  const aliSort:Record<string,string>={deals:"SALE_PRICE_ASC","price-asc":"SALE_PRICE_ASC","price-desc":"SALE_PRICE_DESC",
    trending:"LAST_VOLUME_DESC",rating:"EVALUATE_RATE_DESC"};
  const r=await aliCall(feed?"aliexpress.affiliate.hotproduct.query":"aliexpress.affiliate.product.query",{
    ...(feed?{}:{keywords:(q||"hot products").slice(0,200)}),...(categoryId?{category_ids:categoryId}:{}),
    ...(!feed&&aliSort[sort]?{sort:aliSort[sort]}:{}),
    page_no:String(page),page_size:String(Math.min(Math.max(size,1),50))});
  const result=r?.data?.aliexpress_affiliate_product_query_response?.resp_result?.result
    ||r?.data?.aliexpress_affiliate_hotproduct_query_response?.resp_result?.result;
  const err=r?.data?.error_response;
  if((err||!result)&&feed) return searchAliExpress(q,page,size,sort,true,categoryId);
  if(err||!result){
    lastStatus={supplier:"aliexpress",connected:false,products:0,priced:0,
      error:err?`${err.code||"AliExpress error"}: ${err.msg||""}`.trim():"AliExpress approval/tracking_id chahiye"};
    return {products:[],total:null,status:lastStatus};
  }
  const list=result.products?.product||[];
  const products:Product[]=(Array.isArray(list)?list:[]).map((p:any)=>aliRow(p)).filter(p=>p.priceCents>0);
  const total=result.total_record_count!=null?Number(result.total_record_count):null;
  lastSyncedAt=new Date().toISOString();
  lastStatus={supplier:"aliexpress",connected:true,products:products.length,priced:products.length,remoteTotal:total,
    detail:`AliExpress live page ${page} — ${products.length} products, total ${total??"?"}`};
  const data:RemotePage={products,total,status:lastStatus};
  if(pageCache.size>=PAGE_CACHE_MAX) pageCache.delete(pageCache.keys().next().value as string);
  pageCache.set(key,{at:Date.now(),data});
  return data;
}

export type AliCategory = { id:string; name:string; parentId:string };
let catCache:{at:number;data:AliCategory[]}|null=null;
export async function getAliCategories():Promise<{categories:AliCategory[];total:number;connected:boolean;error?:string}>{
  if(catCache && Date.now()-catCache.at<CATEGORY_TTL)
    return {categories:catCache.data,total:catCache.data.length,connected:true};
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret)
    return {categories:[],total:0,connected:false,error:"AliExpress keys not saved — 5,900 categories keys ke baad live aayengi"};
  const r=await aliCall("aliexpress.affiliate.category.get",{});
  const root=r?.data?.aliexpress_affiliate_category_get_response?.resp_result?.result
    ||r?.data?.aliexpress_affiliate_category_get_response?.result||r?.data;
  const found=new Map<string,AliCategory>();
  const walk=(v:any)=>{
    if(!v||typeof v!=="object") return;
    if(Array.isArray(v)){ v.forEach(walk); return; }
    const id=v.category_id??v.categoryId, name=v.category_name??v.categoryName;
    if(id!=null&&name) found.set(String(id),{id:String(id),name:String(name),
      parentId:String(v.parent_category_id??v.parentCategoryId??"0")});
    Object.values(v).forEach(walk);
  };
  walk(root);
  const categories=[...found.values()];
  if(!categories.length){
    const err=r?.data?.error_response;
    return {categories:[],total:0,connected:false,
      error:err?`${err.code}: ${err.msg}`:"AliExpress categories nahi mili — approval check karein"};
  }
  catCache={at:Date.now(),data:categories};
  return {categories,total:categories.length,connected:true};
}

export async function getLiveCatalog(force=false):Promise<LiveCatalog>{
  if(force) clearCatalogCache();
  const first=await searchAliExpress("",1,50);
  return { products:first.products, sources:[first.status], syncedAt:lastSyncedAt||new Date().toISOString(),
    profitPercent:readDB().profitPercent, fromCache:false, remoteTotal:first.total };
}

export async function searchLiveCatalog(opts:{q?:string;category?:string;categoryId?:string;sort?:string;maxPrice?:number;limit?:number;offset?:number}){
  const q=(opts.q||"").trim(); const cat=(opts.category||"").trim();
  const sort=opts.sort||"featured"; const max=opts.maxPrice||0;
  const limit=Math.min(Math.max(opts.limit||48,1),50); // AliExpress page max 50
  const offset=Math.max(opts.offset||0,0);
  const page=Math.floor(offset/limit)+1;
  const keyword=[q,cat].filter(Boolean).join(" ").trim();
  const remote=await searchAliExpress(opts.categoryId?q:keyword,page,limit,sort,false,opts.categoryId||"");
  let products=remote.products.filter(p=>!max||p.priceCents<=max*100);
  if(sort==="price-asc"||sort==="deals")products=[...products].sort((a,b)=>a.priceCents-b.priceCents);
  if(sort==="price-desc")products=[...products].sort((a,b)=>b.priceCents-a.priceCents);
  if(sort==="rating"||sort==="trending")products=[...products].sort((a,b)=>b.rating-a.rating);
  const total=remote.total??products.length;
  const cats=await getAliCategories().catch(()=>null);
  const topCats=cats?.categories.filter(c=>c.parentId==="0"||c.parentId==="").slice(0,20).map(c=>c.name);
  return { products, total, localTotal:0, remoteTotal:remote.total??0, limit, offset, page,
    nextOffset:offset+limit, hasMore:remote.total!=null?page*limit<remote.total:products.length>=limit,
    categories:topCats?.length?topCats:ALI_CATEGORIES, allCategories:cats?.total||0, categoriesTarget:5900,
    catalogTotal:total, sellable:total, unpriced:0,
    profitPercent:readDB().profitPercent, syncedAt:lastSyncedAt, autoSync:AUTO_SYNC, fromCache:false,
    sources:[remote.status] as SourceStatus[] };
}

export async function getLiveProduct(id:string){
  let product:Product|null=null;
  // Real-time: product/order price pehle fresh AliExpress API se verify;
  // API fail ho to sirf 60-second RAM cache fallback hai.
  if(id.startsWith("aliexpress-")){
    // Cache miss (doosra Worker isolate): AliExpress product-detail API try.
    const pid=id.slice("aliexpress-".length).replace(/[^0-9]/g,"");
    if(pid){
      const r=await aliCall("aliexpress.affiliate.productdetail.get",{product_ids:pid});
      const list=r?.data?.aliexpress_affiliate_productdetail_get_response?.resp_result?.result?.products?.product||[];
      const found=(Array.isArray(list)?list:[]).map((p:any)=>aliRow(p)).find(p=>p.priceCents>0);
      if(found) product=found;
    }
  }
  if(!product){
    for(const {data,at} of pageCache.values()){
      if(Date.now()-at>=PAGE_TTL) continue;
      product=data.products.find(p=>p.id===id&&p.priceCents>0)||null;
      if(product) break;
    }
  }
  let related:Product[]=[];
  if(product){
    const rel=await searchAliExpress(product.name.split(/\s+/).slice(0,3).join(" "),1,8).catch(()=>null);
    related=(rel?.products||[]).filter(p=>p.id!==id).slice(0,4);
  }
  return { product, related };
}

export function catalogStats(c:LiveCatalog){
  const total=c.remoteTotal??c.products.length;
  return { total, sellable:total, priced:total, unpriced:0,
    categories:ALI_CATEGORIES, allCategories:0, lowStock:0 };
}
