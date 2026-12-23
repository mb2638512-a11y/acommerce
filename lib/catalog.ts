import crypto from "crypto";
import { readDB, readKeys, type Product } from "./db";

// Museshop live catalog — products storage mein NAHI jate, zero kharcha.
// Bounded catalogs (DummyJSON, Printful, Printify blueprints/shop) chhote
// hain, is liye RAM cache mein rehte hain. Bade catalogs (CJ, AliExpress —
// 200M scale) kabhi sync/download nahi hote: user search/page khole to
// server-side live API se sirf wahi page (20-50 products) aata hai, 25%
// munafa lag kar dikhta hai, aur sirf recent pages ka chhota RAM cache hai.
// Isi liye catalog 200M ho tab bhi store halka rehta hai.
// Supplier keys Boss Admin mein paste karta hai (chat/GitHub mein kabhi nahi).

export type SourceStatus = { supplier:string; connected:boolean; products:number; priced:number; remoteTotal?:number|null; detail?:string; error?:string };
export type LiveCatalog = { products:Product[]; sources:SourceStatus[]; syncedAt:string; profitPercent:number; fromCache:boolean };

const TTL = Math.max(60_000, Number(process.env.CATALOG_TTL_MS || 60 * 60_000));
type Cache = { at:number; data:LiveCatalog|null; promise?:Promise<LiveCatalog> };
const g = globalThis as any;
const cache: Cache = g.__museshopCatalog || (g.__museshopCatalog = { at:0, data:null });

export function clearCatalogCache(){ cache.at = 0; cache.data = null; cache.promise = undefined; pageCache.clear(); }
export function catalogCacheStatus(){ return cache.data ? { syncedAt:cache.data.syncedAt, products:cache.data.products.length } : null; }

const strip = (s="") => String(s).replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
async function getJSON(url:string, init:RequestInit={}, tries=3){
  for(let i=0;i<tries;i++){
    try{
      const r = await fetch(url,{...init,headers:{"User-Agent":"Museshop/1.0",...(init.headers||{})},cache:"no-store",
        signal: AbortSignal.timeout(15_000)});
      const t = await r.text(); let d:any; try{d=JSON.parse(t)}catch{d=null}
      if(r.ok) return {ok:true,status:r.status,data:d};
      if(r.status===429){ await new Promise(s=>setTimeout(s,1500*(i+1))); continue; }
      return {ok:false,status:r.status,data:d};
    }catch{ await new Promise(s=>setTimeout(s,800*(i+1))); }
  }
  return {ok:false,status:0,data:null};
}

function pricer(source:string){
  // Boss ka 25% har supplier/key par auto: global profitPercent hi source of
  // truth hai. Purani key par alag markupPercent reh gaya ho to bhi ignore —
  // catalog/printful/printify/cj/aliexpress sab par sell = cost + 25%.
  void source; const markup=readDB().profitPercent;
  return (costCents:number)=>{ const priceCents=costCents>0?Math.round(costCents*(1+markup/100)):0;
    return { costCents, priceCents, compareAtCents:priceCents>0?Math.round(priceCents*1.25):0 }; };
}
function row(source:string,externalId:string,p:Partial<Product>&{name:string}):Product{
  const id=source==="catalog"?externalId:`${source}-${externalId}`;
  return { id, name:p.name, description:p.description||p.name, category:p.category||source,
    costCents:p.costCents||0, priceCents:p.priceCents||0, compareAtCents:p.compareAtCents||0,
    stock:p.stock??99, sku:p.sku||id.toUpperCase(), imageUrl:p.imageUrl||"", rating:p.rating||4.5,
    source, externalId, active:p.active??true };
}
const moneyCents = (v:any)=>{ const n=parseFloat(String(v??"").replace(/[^0-9.]/g,"")); return Number.isFinite(n)?Math.round(n*100):0; };

// ---------- Bounded catalogs (RAM cache) ----------
async function fetchCatalog():Promise<{products:Product[];status:SourceStatus}>{
  const price=pricer("catalog");
  const r=await getJSON("https://dummyjson.com/products?limit=0");
  const list=r.data?.products||[];
  const products:Product[]=list.map((p:any)=>row("catalog",`p${p.id}`,{ name:p.title, description:p.description, category:p.category,
    ...price(Math.round(p.price*100)), stock:p.stock??50, sku:p.sku||`MS-${p.id}`, imageUrl:p.thumbnail, rating:p.rating||4.5 }));
  return { products, status:{supplier:"catalog",connected:!!list.length,products:products.length,priced:products.filter(p=>p.priceCents>0).length,
    remoteTotal:r.data?.total??products.length,
    detail:list.length?"DummyJSON live catalog":"DummyJSON unreachable", error:list.length?undefined:"Catalog API unreachable"} };
}

async function fetchPrintful():Promise<{products:Product[];status:SourceStatus}>{
  const price=pricer("printful");
  const cats=await getJSON("https://api.printful.com/categories");
  const catTitle=new Map<number,string>((cats.data?.result?.categories||[]).map((c:any)=>[c.id,c.title]));
  const first=await getJSON("https://api.printful.com/catalog/products?limit=100&offset=0");
  const total=first.data?.result?.pagination?.totalCount||0;
  if(!total) return {products:[],status:{supplier:"printful",connected:false,products:0,priced:0,error:"Printful catalog unreachable"}};
  const offsets=[]; for(let o=100;o<Math.min(total,2000);o+=100) offsets.push(o);
  const pages=await Promise.all(offsets.map(o=>getJSON(`https://api.printful.com/catalog/products?limit=100&offset=${o}`)));
  const seen=new Map<string,Product>();
  for(const page of [first,...pages]) for(const p of (page.data?.result?.products||[])){
    if(!(p.price>0)) continue;
    seen.set(String(p.id),row("printful",String(p.id),{ name:p.display_name, description:strip(p.description).slice(0,600)||p.display_name,
      category:catTitle.get(p.category_id)||"Print-on-Demand", ...price(Math.round(p.price*100)), sku:`PF-${p.id}`, imageUrl:p.image_url }));
  }
  const products=[...seen.values()];
  return { products, status:{supplier:"printful",connected:true,products:products.length,priced:products.filter(p=>p.priceCents>0).length,
    remoteTotal:total, detail:`Printful live catalog ${products.length} priced products`} };
}

async function fetchPrintify():Promise<{products:Product[];status:SourceStatus}>{
  const price=pricer("printify"); const k=readKeys().printify||{};
  const products:Product[]=[]; let shopCount=0;
  if(k.apiKey){
    const shops=await getJSON("https://api.printify.com/v1/shops.json",{headers:{Authorization:`Bearer ${k.apiKey}`}});
    for(const shop of (Array.isArray(shops.data)?shops.data:[]).slice(0,5)){
      for(let page=1;page<=20;page++){
        const r=await getJSON(`https://api.printify.com/v1/shops/${shop.id}/products.json?limit=50&page=${page}`,{headers:{Authorization:`Bearer ${k.apiKey}`}});
        const list=r.data?.data||[]; if(!list.length) break;
        for(const p of list){ const v=p.variants?.[0]||{}; const cost=v.cost||v.price||0;
          products.push(row("printify",String(p.id),{ name:p.title, description:strip(p.description).slice(0,600)||p.title,
            category:"Print-on-Demand", ...price(cost), imageUrl:p.images?.[0]?.src||"", active:cost>0 })); shopCount++; }
        if(list.length<50) break;
      }
    }
  }
  // Public blueprint catalog — cost public nahi, inactive/price 0, jhooti
  // price nahi. Note: 2026-12-23 check mein ye endpoint bina key ke
  // "Unauthenticated" dene laga hai; key ho to priced shop products aate hain.
  const bp=await getJSON("https://api.printify.com/v1/catalog/blueprints.json",
    k.apiKey?{headers:{Authorization:`Bearer ${k.apiKey}`}}:{},2);
  const blueprints=Array.isArray(bp.data)?bp.data:[];
  for(const b of blueprints) products.push(row("printify",`bp-${b.id}`,{ name:b.brand?`${b.title} — ${b.brand}`:b.title,
    description:strip(b.description).slice(0,600)||b.title, category:"Print-on-Demand",
    costCents:0,priceCents:0,compareAtCents:0,stock:0,sku:`PY-${b.id}`,imageUrl:b.images?.[0]||"",active:false }));
  return { products, status:{supplier:"printify",connected:shopCount>0,products:products.length,
    priced:products.filter(p=>p.priceCents>0).length, remoteTotal:blueprints.length||null,
    detail:shopCount?`Printify shop ${shopCount} priced + ${blueprints.length} blueprints live`
      :blueprints.length?`Printify ${blueprints.length} blueprints live (inactive — cost Boss key/shop se)`
      :"Printify API key chahiye — Admin mein key paste karte hi shop products live",
    error:shopCount?undefined:(k.apiKey?"Printify shop mein priced products nahi mile":"No API key saved")} };
}

// ---------- Bade catalogs: live search + pagination (200M scale) ----------
// Sirf manga gaya page API se aata hai; total API khud batata hai.
export type RemotePage = { products:Product[]; total:number|null; status:SourceStatus };
const pageCache = new Map<string,{at:number;data:RemotePage}>();
const PAGE_TTL = 5*60_000, PAGE_CACHE_MAX = 60;
function cachedPage(key:string){ const hit=pageCache.get(key); return hit && Date.now()-hit.at<PAGE_TTL ? hit.data : null; }
function storePage(key:string,data:RemotePage){
  if(pageCache.size>=PAGE_CACHE_MAX) pageCache.delete(pageCache.keys().next().value as string);
  pageCache.set(key,{at:Date.now(),data}); return data;
}

let cjToken:{value:string;at:number}|null=null;
async function cjAccessToken():Promise<string|null>{
  const k=readKeys().cj||{}; if(!k.apiKey) return null;
  if(cjToken && Date.now()-cjToken.at<50*60_000) return cjToken.value;
  const auth=await getJSON("https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken",
    {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({apiKey:k.apiKey})});
  const token=auth.data?.data?.accessToken||null;
  cjToken = token ? {value:token,at:Date.now()} : null;
  return token;
}
export async function searchCJ(q:string,page:number,size:number):Promise<RemotePage>{
  const k=readKeys().cj||{};
  if(!k.apiKey) return {products:[],total:null,status:{supplier:"cj",connected:false,products:0,priced:0,error:"No API key saved"}};
  const key=`cj|${q}|${page}|${size}`; const hit=cachedPage(key); if(hit) return hit;
  const token=await cjAccessToken();
  if(!token) return {products:[],total:null,status:{supplier:"cj",connected:false,products:0,priced:0,error:"CJ auth failed — key check karein"}};
  const price=pricer("cj");
  const params=new URLSearchParams({page:String(page),size:String(Math.min(size,100))});
  if(q) params.set("keyWord",q.slice(0,200));
  let r=await getJSON(`https://developers.cjdropshipping.com/api2.0/v1/product/listV2?${params}`,{headers:{"CJ-Access-Token":token}});
  let list=r.data?.data?.content||r.data?.data?.list||[];
  let total=r.data?.data?.totalRecords??r.data?.data?.total??null;
  if(!Array.isArray(list)||!list.length){
    // Fallback purana list endpoint (productNameEn fuzzy search).
    const p2=new URLSearchParams({pageNum:String(page),pageSize:String(Math.min(size,200))});
    if(q) p2.set("productNameEn",q.slice(0,200));
    r=await getJSON(`https://developers.cjdropshipping.com/api2.0/v1/product/list?${p2}`,{headers:{"CJ-Access-Token":token}});
    list=r.data?.data?.list||[]; total=r.data?.data?.total??total;
  }
  const products:Product[]=(Array.isArray(list)?list:[]).map((p:any)=>row("cj",String(p.pid||p.id),{
    name:p.productNameEn||p.nameEn||"CJ product", category:p.categoryName||"CJ Dropshipping",
    imageUrl:p.bigImage||p.productImage||"", stock:p.warehouseInventoryNum??99,
    ...price(moneyCents(p.sellPrice)) })).filter((p:Product)=>p.priceCents>0);
  return storePage(key,{products,total:total!=null?Number(total):null,
    status:{supplier:"cj",connected:true,products:products.length,priced:products.length,remoteTotal:total!=null?Number(total):null,
      detail:`CJ live search page ${page} — ${products.length} products`}});
}

function aliSign(params:Record<string,string>,secret:string){
  const base=Object.keys(params).sort().map(x=>x+params[x]).join("");
  return crypto.createHash("md5").update(secret+base+secret).digest("hex").toUpperCase();
}
export async function searchAliExpress(q:string,page:number,size:number,sort="",fallback=false):Promise<RemotePage>{
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret) return {products:[],total:null,
    status:{supplier:"aliexpress",connected:false,products:0,priced:0,error:"App Key/Secret not saved — DS/affiliate approval ke baad Admin mein paste karein"}};
  const key=`ali|${q}|${page}|${size}|${sort}|${fallback}`; const hit=cachedPage(key); if(hit) return hit;
  const price=pricer("aliexpress");
  // Feed (khali search): hotproduct query = AliExpress ka poora bada catalog
  // page-by-page, total_record_count API khud batata hai (111M+ scale).
  // Search: product.query keywords ke saath. Dono mein sirf manga gaya page.
  const feed=!q&&!fallback;
  const aliSort:Record<string,string>={deals:"SALE_PRICE_ASC","price-asc":"SALE_PRICE_ASC","price-desc":"SALE_PRICE_DESC",
    trending:"LAST_VOLUME_DESC",rating:"EVALUATE_RATE_DESC",flash:"SALE_PRICE_ASC"};
  const params:Record<string,string>={method:feed?"aliexpress.affiliate.hotproduct.query":"aliexpress.affiliate.product.query",app_key:k.appKey,
    timestamp:new Date().toISOString().slice(0,19).replace("T"," "),format:"json",v:"2.0",sign_method:"md5",
    ...(feed?{}:{keywords:(q||"hot products").slice(0,200)}),
    ...(!feed&&aliSort[sort]?{sort:aliSort[sort]}:{}),
    page_no:String(page),page_size:String(Math.min(size,50)),
    target_currency:"USD",target_language:"EN",ship_to_country:"PK",
    fields:"product_id,product_title,sale_price,original_price,product_main_image_url,evaluate_rate,lastest_volume",
    ...(k.trackingId?{tracking_id:k.trackingId}:{}),...(k.accessToken?{session:k.accessToken}:{})};
  params.sign=aliSign(params,k.appSecret);
  const r=await getJSON("https://api-sg.aliexpress.com/sync?"+new URLSearchParams(params));
  const result=r.data?.aliexpress_affiliate_product_query_response?.resp_result?.result
    ||r.data?.aliexpress_affiliate_hotproduct_query_response?.resp_result?.result;
  const err=r.data?.error_response;
  if((err||!result)&&feed) return searchAliExpress(q,page,size,sort,true);
  if(err||!result) return {products:[],total:null,status:{supplier:"aliexpress",connected:false,products:0,priced:0,
    error:err?`${err.code||"AliExpress error"}: ${err.msg||""}`.trim():"AliExpress feed approval/tracking_id chahiye"}};
  const list=result.products?.product||[];
  const products:Product[]=list.map((p:any)=>row("aliexpress",String(p.product_id),{
    name:p.product_title||"AliExpress product", category:"AliExpress",
    imageUrl:p.product_main_image_url||"", rating:parseFloat(p.evaluate_rate)||4.5,
    ...price(moneyCents(p.sale_price)) })).filter((p:Product)=>p.priceCents>0);
  const total=result.total_record_count!=null?Number(result.total_record_count):null;
  return storePage(key,{products,total,
    status:{supplier:"aliexpress",connected:true,products:products.length,priced:products.length,remoteTotal:total,
      detail:`AliExpress live search page ${page} — ${products.length} products, total ${total??"?"}`}});
}

async function probeRemote():Promise<SourceStatus[]>{
  // Sync/status ke liye sirf pehla chhota page — poora catalog kabhi nahi.
  const [cj,ali]=await Promise.all([searchCJ("",1,1).catch(()=>null),searchAliExpress("",1,1).catch(()=>null)]);
  return [cj?.status||{supplier:"cj",connected:false,products:0,priced:0,error:"CJ unreachable"},
          ali?.status||{supplier:"aliexpress",connected:false,products:0,priced:0,error:"AliExpress unreachable"}];
}

async function buildCatalog():Promise<LiveCatalog>{
  const [catalog,printful,printify,remote]=await Promise.all([
    fetchCatalog(),fetchPrintful(),fetchPrintify(),probeRemote()]);
  const byId=new Map<string,Product>();
  for(const part of [catalog,printful,printify]) for(const p of part.products) if(!byId.has(p.id)) byId.set(p.id,p);
  const products=[...byId.values()];
  if(!products.length && cache.data) return { ...cache.data, fromCache:true };
  return { products, sources:[catalog.status,printful.status,printify.status,...remote],
    syncedAt:new Date().toISOString(), profitPercent:readDB().profitPercent, fromCache:false };
}

export async function getLiveCatalog(force=false):Promise<LiveCatalog>{
  if(!force && cache.data && Date.now()-cache.at<TTL) return { ...cache.data, fromCache:true };
  if(cache.promise) return cache.promise; // ek hi sync, duplicate builds nahi
  if(!force && cache.data){ void getLiveCatalog(true).catch(()=>{}); return { ...cache.data, fromCache:true }; }
  cache.promise=buildCatalog().then(data=>{ cache.data=data; cache.at=Date.now(); cache.promise=undefined; return data; })
    .catch(e=>{ cache.promise=undefined; if(cache.data) return { ...cache.data, fromCache:true }; throw e; });
  return cache.promise;
}

// Ek search/page: bounded catalog RAM se filter, bade catalog API se live page.
// total = jo API/known catalog sach mein batata hai; 200M storage mein nahi.
export async function searchLiveCatalog(opts:{q?:string;category?:string;sort?:string;maxPrice?:number;limit?:number;offset?:number}){
  const q=(opts.q||"").trim().toLowerCase(); const cat=opts.category||"";
  const sort=opts.sort||"featured"; const max=opts.maxPrice||0;
  const limit=Math.min(Math.max(opts.limit||48,1),100);
  const offset=Math.max(opts.offset||0,0);
  const catalog=await getLiveCatalog(); const stats=catalogStats(catalog);
  let local=catalog.products.filter(p=>p.active&&p.priceCents>0
    &&(!q||p.name.toLowerCase().includes(q)||p.category.toLowerCase().includes(q)||p.description.toLowerCase().includes(q))
    &&(!cat||p.category===cat)&&(!max||p.priceCents<=max*100));
  if(sort==="price-asc")local=[...local].sort((a,b)=>a.priceCents-b.priceCents);
  if(sort==="price-desc")local=[...local].sort((a,b)=>b.priceCents-a.priceCents);
  if(sort==="rating"||sort==="trending")local=[...local].sort((a,b)=>b.rating-a.rating);
  if(sort==="deals")local=[...local].sort((a,b)=>a.priceCents-b.priceCents);
  if(sort==="flash")local=[...local].sort((a,b)=>
    ((b.compareAtCents-b.priceCents)/Math.max(1,b.compareAtCents))-((a.compareAtCents-a.priceCents)/Math.max(1,a.compareAtCents))
    ||a.priceCents-b.priceCents);

  // Bada catalog (CJ/AliExpress 111M+ scale): har page par local catalog aur
  // remote API dono ka fixed quota — is se pagination mein na product skip
  // hota hai na duplicate aata hai, aur poora catalog kabhi storage/RAM mein
  // nahi aata. offset page-cursor hai (item count nahi); UI nextOffset use
  // karti hai. Category select ho to wahi lafz remote API ka keyword banta
  // hai taake remote products category feed mein bhi dikhein.
  const keys=readKeys();
  const remoteConfigured=!!(keys.cj?.apiKey||(keys.aliexpress?.appKey&&keys.aliexpress?.appSecret));
  const page=Math.floor(offset/limit)+1;
  const localQuota=remoteConfigured?Math.ceil(limit/2):limit;
  const remoteQuota=limit-localQuota;
  const remoteQuery=q||cat.toLowerCase();
  // Status hamesha exact: key na ho to bhi CJ/AliExpress ka blocker response
  // mein dikhta hai, count chhupa nahi rehta. Bina key koi network call nahi.
  const remotePages = await Promise.all([
    searchCJ(remoteQuery,page,Math.max(remoteQuota,1)).catch(()=>null),
    searchAliExpress(remoteQuery,page,Math.max(remoteQuota,1),sort).catch(()=>null)]);
  const remote=remotePages.flatMap(r=>r?.products||[])
    .filter(p=>!max||p.priceCents<=max*100);
  const remoteTotal=remotePages.reduce((s,r)=>s+(r?.total||0),0);
  const localPage=local.slice((page-1)*localQuota,(page-1)*localQuota+localQuota);
  const seen=new Set<string>(); let merged:Product[]=[];
  for(let i=0;i<Math.max(localPage.length,remote.length);i++){
    for(const p of [localPage[i],remote[i]]){
      if(!p||seen.has(p.id)) continue; seen.add(p.id); merged.push(p);
    }
  }
  merged=merged.slice(0,limit);
  if(sort==="price-asc"||sort==="deals")merged=[...merged].sort((a,b)=>a.priceCents-b.priceCents);
  if(sort==="price-desc")merged=[...merged].sort((a,b)=>b.priceCents-a.priceCents);
  if(sort==="rating"||sort==="trending")merged=[...merged].sort((a,b)=>b.rating-a.rating);
  const total=local.length+remoteTotal;
  const hasMore=page*localQuota<local.length
    ||remotePages.some(r=>r&&(r.total!=null?page*remoteQuota<r.total:r.products.length>=remoteQuota&&remoteQuota>0));
  return { products:merged, total, localTotal:local.length, remoteTotal, limit, offset, page,
    nextOffset:offset+limit, hasMore, categories:stats.categories, allCategories:stats.allCategories,
    catalogTotal:stats.total, sellable:stats.sellable, unpriced:stats.unpriced,
    profitPercent:catalog.profitPercent, syncedAt:catalog.syncedAt, fromCache:catalog.fromCache,
    sources:[...catalog.sources.filter(s=>s.supplier!=="cj"&&s.supplier!=="aliexpress"),
             ...remotePages.map(r=>r?.status).filter(Boolean)] as SourceStatus[] };
}

export async function getLiveProduct(id:string){
  const {products}=await getLiveCatalog();
  let product=products.find(p=>p.id===id && p.active && p.priceCents>0) || null;
  if(!product && (id.startsWith("cj-")||id.startsWith("aliexpress-"))){
    // Remote product detail: recent live pages ke RAM cache se (storage nahi).
    for(const {data} of pageCache.values()){
      product=data.products.find(p=>p.id===id && p.priceCents>0) || null;
      if(product) break;
    }
  }
  const related=product?products.filter(p=>p.active&&p.priceCents>0&&p.category===product!.category&&p.id!==id).slice(0,4):[];
  return { product, related };
}
export function catalogStats(c:LiveCatalog){
  const sellable=c.products.filter(p=>p.active&&p.priceCents>0);
  return { total:c.products.length, sellable:sellable.length, priced:c.products.filter(p=>p.priceCents>0).length,
    unpriced:c.products.filter(p=>p.priceCents<=0).length,
    categories:[...new Set(sellable.map(p=>p.category))].sort(),
    allCategories:[...new Set(c.products.map(p=>p.category))].length,
    lowStock:sellable.filter(p=>p.stock<10).length };
}
