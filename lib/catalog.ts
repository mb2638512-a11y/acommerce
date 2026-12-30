import crypto from "crypto";
import { readKeys, type Product } from "./db";
import { cleanProductDescription } from "./description";
import { getSettings, listFeatured } from "./settings";
import { getD1Raw } from "./orders";
import { countryInfo } from "./countries";
import { fxRate, fxRates } from "./fx";
import { priceProduct, DEFAULT_PRICING, type PricingSettings } from "./pricing";
import { getFreight, getFreightBatch, saveFreight } from "./freight-cache";
import { toUsdCents, MAX_SELL_CENTS, type LocaleCtx } from "./currency";
import { understandQuery } from "./search-smart";
import { aiKeyword, aiUnderstand, aiRerank } from "./ai-search";
import { diversify, qualityScore } from "./personal";

// Mulk/currency context: supplier ko countryCode mulk ka jata hai lekin
// currency HAMESHA USD — qeemat ka base USD cents hai, display conversion
// sirf asal FX rate se frontend par. (Pehle local currency mangne se
// supplier PKR amount deta tha aur wo USD samajh kar dobara rate se
// multiply ho jata tha: charger Rs 2,033,295 wala bug, 2026-12-30.)
export type { LocaleCtx };
export async function localeCtx(country?: string): Promise<LocaleCtx> {
  const info = countryInfo(country);
  const [fx, rates] = await Promise.all([
    info.currency === "USD" ? null : fxRate(info.currency).catch(() => null),
    fxRates().catch(() => null),
  ]);
  return { country: info.code, currency: "USD",
    displayCurrency: info.currency,
    rate: fx?.rate ?? rates?.[info.currency] ?? null, rates };
}
const rowCurrencyOf = (p: any) => pick(p, ["targetSalePriceCurrency","target_sale_price_currency",
  "salePriceCurrency","sale_price_currency","currencyCode","currency_code","currency",
  "targetOriginalPriceCurrency","originalPriceCurrency"]);

// Museshop — sirf AliExpress. Printful/Printify/CJ/DummyJSON hata diye gaye.
// LIVE CATALOG ACCESS, STORED PRODUCTS = 0: 111M+ catalog storage/RAM mein
// sync NAHI hota (na mumkin hai, na zaroorat) — search/feed page par
// server-side live AliExpress API se sirf wahi page (max 50) aata hai,
// Net-margin pricing model lag kar (lib/pricing.ts). Sirf recent pages ka
// chhota RAM cache hai.
// Categories albata gehra sync hoti hain (top + subcategories, neeche dekho)
// kyunke unki tadaad hazaron mein hai, karoron mein nahi.
// Keys Boss Cloudflare secrets/Admin mein paste karega — chat/GitHub kabhi nahi.

export type SourceStatus = { supplier:string; connected:boolean; products:number; priced:number; remoteTotal?:number|null; detail?:string; error?:string };
export type LiveCatalog = { products:Product[]; sources:SourceStatus[]; syncedAt:string; profitPercent:number; fromCache:boolean; remoteTotal:number|null };
export type RemotePage = { products:Product[]; total:number|null; status:SourceStatus };

export const ALI_CATEGORIES = ["Electronics","Phones & Accessories","Fashion","Home & Garden","Beauty & Health","Sports & Outdoors","Toys & Hobbies","Automotive","Jewelry & Watches","Bags & Shoes"];

const pageCache = new Map<string,{at:number;data:RemotePage}>();
// Listed products ka chhota index (30 min): detail API fail ho ya doosra
// isolate ho to bhi listed product "not found" na ho — basic detail yahin se.
const productIndex = new Map<string,{at:number;product:Product}>();
const PRODUCT_INDEX_TTL = 30*60*1000, PRODUCT_INDEX_MAX = 3000;
function indexProducts(list:Product[]){
  const now=Date.now();
  for(const p of list){ if(p.externalId&&p.priceCents>0) productIndex.set(p.externalId,{at:now,product:p}); }
  while(productIndex.size>PRODUCT_INDEX_MAX)
    productIndex.delete(productIndex.keys().next().value as string);
}
export const AUTO_SYNC = { productPageSeconds: 30, categoriesSeconds: 300, frontendSeconds: 30 } as const;
const PAGE_TTL = AUTO_SYNC.productPageSeconds*1000, PAGE_CACHE_MAX = 120;
// Stale-while-revalidate: fresh 30s, phir 3 min tak purana cache foran
// do aur background mein refresh karo; supplier error/429 par bhi purana
// cache hi chalega taake store kabhi khaali na dikhe.
const PAGE_STALE_MS = 3*60*1000; // 3 min tak stale foran + fresh peeche; us se purana synchronous fresh, fail par stale fallback
const inflight = new Map<string,Promise<RemotePage>>();
let lastStatus: SourceStatus = {supplier:"aliexpress",connected:false,products:0,priced:0,error:"AliExpress keys not saved yet"};
let lastSyncedAt: string|null = null;

export function clearCatalogCache(){ pageCache.clear(); }
export function catalogCacheStatus(){
  let products=0; for(const {data} of pageCache.values()) products+=data.products.length;
  return { syncedAt:lastSyncedAt, products, autoSync:AUTO_SYNC };
}

async function getJSON(url:string, tries=2, timeoutMs=8000){
  for(let i=0;i<tries;i++){
    try{
      const r=await fetch(url,{headers:{"User-Agent":"Museshop/1.0"},cache:"no-store",signal:AbortSignal.timeout(timeoutMs)});
      const t=await r.text(); let d:any; try{d=JSON.parse(t)}catch{d=null}
      if(r.ok) return {ok:true,status:r.status,data:d};
      if(r.status===429&&i<tries-1){ await new Promise(s=>setTimeout(s,700*(i+1))); continue; }
      return {ok:false,status:r.status,data:d};
    }catch{ if(i<tries-1) await new Promise(s=>setTimeout(s,400*(i+1))); }
  }
  return {ok:false,status:0,data:null};
}

// Pricing model settings (admin se badal sakti hain): margin tiers,
// payment fee buffer, freight buffer. Har fetch se pehle refresh.
let currentPricing:PricingSettings={...DEFAULT_PRICING};
async function refreshMarkup(){ try{ currentPricing=await getSettings(); }catch{} return currentPricing; }
function pricer(){
  const settings=currentPricing;
  return (costCents:number,originalCostCents=0,
    opts:{category?:string;freightCents?:number|null}={})=>{
    const b=priceProduct(costCents,originalCostCents,{...opts,settings});
    return { costCents:b.costCents, priceCents:b.priceCents,
      compareAtCents:b.compareAtCents, originalCostCents:b.originalCostCents,
      freightCents:b.freightCents, freightEstimated:b.freightEstimated,
      feeCents:b.feeCents, profitCents:b.profitCents,
      marginPercent:b.marginPercent };
  };
}
const moneyCents=(v:any):number=>{
  // Price kabhi number, kabhi "US $1.23", kabhi range "1.00 - 2.00",
  // kabhi object {value|amount|price|formattedPrice} aata hai — sab handle.
  if(v&&typeof v==="object")
    return moneyCents(v.value??v.amount??v.price??v.salePrice??v.formattedPrice??v.formatted_price??v.text??"");
  const m=String(v??"").replace(/,/g,"").match(/\d+(?:\.\d+)?/);
  const n=m?parseFloat(m[0]):NaN;
  return Number.isFinite(n)?Math.round(n*100):0;
};
const pick=(p:any,keys:string[])=>{ for(const k of keys){ const v=p?.[k];
  if(v!==undefined&&v!==null&&v!=="") return v; } return undefined; };
// Halal filter (Boss ka rule): haram/ghalat products kabhi store mein nahi aayenge.
const HARAM_TERMS = [
  "alcohol","wine","beer","whisky","whiskey","vodka","liquor","champagne","tequila","gin bottle","rum bottle",
  "pork","bacon","ham sausage","lard",
  "gambling","casino","poker chips","lottery","betting","slot machine","roulette",
  "sex toy","vibrator","dildo","erotic","porn","adult toy","masturbat","bdsm","fetish",
  "cannabis","marijuana","hashish","cocaine","heroin","vape","e-cigarette","nicotine","cigarette","tobacco","hookah","shisha",
  "tarot","astrology","fortune telling","ouija","horoscope",
  "counterfeit","replica watch","fake brand",
];
const haramRe = new RegExp(`\\b(${HARAM_TERMS.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")})\\b`,"i");
export function isHaramText(text:string){ return haramRe.test(String(text||"")); }
// Row mein asal shipping/freight fee ho to wahi (0 = supplier free
// shipping); field hi na ho to null — pricing estimate lagayega.
function rowFreightCents(p:any,rowCur:any,ctx?:LocaleCtx):number|null{
  const v=pick(p,["shippingFee","shipping_fee","freightFee","freight_fee",
    "freight","shippingCost","shipping_cost","deliveryFee","delivery_fee",
    "logisticsFee","logistics_fee"]);
  if(v===undefined) return null;
  if(typeof v==="string"&&/free/i.test(v)) return 0;
  return toUsdCents(moneyCents(v),rowCur,ctx);
}
function aliRow(raw:any, category="Museshop", ctx?:LocaleCtx, freightOverride?:number|null):Product{
  const price=pricer();
  // Row kabhi {item:{...}} / {product:{...}} mein lapeta aata hai.
  const p=(raw&&(raw.item||raw.product||raw.data)&&typeof (raw.item||raw.product||raw.data)==="object"
    &&pick(raw.item||raw.product||raw.data,["title","product_title","subject","itemId","item_id","product_id"]))
    ?(raw.item||raw.product||raw.data):(raw||{});
  const id=String(pick(p,["itemId","item_id","productId","product_id","id","itemid","productIdStr","item_id_str"])??"")
    .replace(/[^0-9]/g,"");
  const title=String(pick(p,["title","product_title","productTitle","itemTitle","subject","name"])||"Museshop product");
  const rowCur=rowCurrencyOf(p);
  const costCents=toUsdCents(moneyCents(pick(p,["targetSalePrice","target_sale_price","salePrice","sale_price",
    "offerSalePrice","offer_sale_price","appSalePrice","app_sale_price","discountPrice","discount_price",
    "price","minPrice","min_price","skuPrice","sku_price","formattedPrice","formatted_price",
    "targetOriginalPrice","target_original_price","originalPrice","original_price","maxPrice","max_price"])
    ??pick(p.priceInfo||p.prices||p.skuInfo||{},["salePrice","price","minPrice","formattedPrice"])),rowCur,ctx);
  const imgRaw=pick(p,["itemMainPic","item_main_pic","product_main_image_url","imageUrl","image_url",
    "mainImage","main_image","picUrl","pic_url","thumbnail","image","itemImage","productImage"]);
  const imgList=pick(p,["images","imageUrls","image_urls","imageList"]);
  const imageUrl=String(imgRaw||(Array.isArray(imgList)?imgList[0]:String(imgList||"").split(/[;,]/)[0])||"");
  let rating=parseFloat(String(pick(p,["score","evaluate_rate","evaluationRate","evaluation_rate",
    "rating","avg_evaluation_rating","starRating","star_rating"])??"").replace(/[^0-9.]/g,""));
  if(!Number.isFinite(rating)||rating<=0) rating=4.5;
  if(rating>5) rating=Math.min(5,rating/20); // evaluate_rate percent (95.5%) -> 5-star scale
  const sold=Number(String(pick(p,["orders","soldCount","sales_count","tradeCount","volume","lastest_volume","latest_volume"])??"").replace(/[^0-9]/g,""));
  const rawCategory=String(pick(p,["itemTopCategoryName","topCategoryName","categoryName","category_name",
      "firstLevelCategoryName","first_level_category_name","second_level_category_name","category"])||category);
  const brandRaw=String(pick(p,["brandName","brand_name","brand"])||"").trim().slice(0,60);
  // Product ke sath aayi category id/name deep sync mein merge hoti hai —
  // har search/feed se categories barhti rehti hain (har side se sync).
  const catObj=(p.categoryInfo||p.categoryDTO||p.categoryDto||{}) as any;
  const topCatId=pick(p,["itemTopCategoryId","topCategoryId","firstLevelCategoryId","first_level_category_id",
    "firstCategoryId","top_category_id","item_top_category_id","categoryId1","level1CategoryId","cateId1"]);
  const topCatName=pick(p,["itemTopCategoryName","topCategoryName","firstLevelCategoryName","first_level_category_name",
    "firstCategoryName","top_category_name","categoryName1","level1CategoryName"]);
  if(topCatId&&topCatName) noteProductCategory(String(topCatId),String(topCatName),"0");
  const subCatId=pick(p,["secondLevelCategoryId","second_level_category_id","categoryId","category_id",
    "secondCategoryId","subCategoryId","sub_category_id","itemCategoryId","item_category_id",
    "categoryId2","level2CategoryId","cateId"])??pick(catObj,["categoryId","category_id","id"]);
  const subCatName=pick(p,["secondLevelCategoryName","second_level_category_name","categoryName","category_name",
    "secondCategoryName","subCategoryName","sub_category_name","itemCategoryName","categoryName2","level2CategoryName"])
    ??pick(catObj,["categoryName","category_name","name"]);
  if(subCatId&&subCatName&&String(subCatId)!==String(topCatId||""))
    noteProductCategory(String(subCatId),String(subCatName),topCatId?String(topCatId):"0");
  // Debug counters: product rows mein category id asal mein aa raha hai ya
  // nahi — field naam ghalat hon to keys sample se pata chalega (values nahi).
  productRowsSeen++;
  if(topCatId||subCatId) productRowsWithCatId++;
  else { const ck=Object.keys(p).filter(k=>/categor|cate/i.test(k));
    if(ck.length) lastProductCatKeys=ck.slice(0,20); }
  const freightActual=freightOverride!==undefined?freightOverride:rowFreightCents(p,rowCur,ctx);
  return { id:`ms-${id}`, name:title,
    description:title,
    // Public label par supplier ka naam kabhi nahi.
    category:/aliexpress/i.test(rawCategory)?"Museshop":rawCategory,
    ...price(costCents,toUsdCents(moneyCents(pick(p,["targetOriginalPrice","target_original_price",
      "originalPrice","original_price","maxPrice","max_price"])),rowCur,ctx),
      {category:rawCategory,freightCents:freightActual}), stock:99, sku:`MS-${id}`,
    imageUrl, rating:Math.round(rating*10)/10, ...(brandRaw&&!/aliexpress/i.test(brandRaw)&&!/^(none|no brand|unbranded|other)$/i.test(brandRaw)?{brand:brandRaw}:{}),
    ...(sold>0?{soldCount:sold}:{}),
    source:"aliexpress", externalId:id, active:true,
    // Free delivery tag sirf asal supplier free shipping par (freight 0
    // verify ho). Pata na ho to tag nahi — jhoot nahi.
    ...(freightActual===0?{freeDelivery:true}:{}) };
}
// List products par asal freight cache lagao: jis product ka asal
// freight is mulk ke liye pehle verify ho chuka hai, uski qeemat usi
// asal fee se dobara banti hai (estimate ki jagah) aur free delivery
// tag sirf freight 0 par lagta hai. Cache na ho to estimate + no tag.
export async function applyFreightCache(products:Product[],country:string):Promise<Product[]>{
  if(!products.length) return products;
  const map=await getFreightBatch(products.map(p=>p.externalId||""),country).catch(()=>new Map());
  if(!map.size) return products;
  return products.map(p=>{
    const rec=p.externalId?map.get(p.externalId):null;
    if(!rec) return p;
    // Qeemat yahan NAHI badalti (ek hi pricing source) — sirf free tag
    // aur delivery din asal freight se.
    return {...p,freeDelivery:rec.freightCents===0,
      ...(rec.minDays||rec.maxDays
        ?{deliveryDays:`${rec.minDays??rec.maxDays}-${rec.maxDays??rec.minDays}`}:{})};
  });
}
// ds.text.search ki list har shape mein nikaalo: products array,
// products.product array, data.products, items/item/list, single object…
function extractProductList(root:any):any[]{
  const asList=(v:any):any[]|null=>{
    if(Array.isArray(v)) return v;
    if(v&&typeof v==="object"){
      for(const k of ["product","products","item","items","list","data","result"])
        if(Array.isArray(v[k])) return v[k];
      if(pick(v,["title","product_title","subject","itemId","item_id","product_id"])) return [v];
    }
    return null;
  };
  const paths=[root?.products,root?.data?.products,root?.result?.products,root?.items,root?.item,
    root?.list,root?.data?.items,root?.data?.list,root?.result?.items,root?.resp_result?.result?.products,
    root?.data,root?.result,root];
  for(const cand of paths){ const l=asList(cand); if(l&&l.length) return l; }
  // Aakhri rasta: kahin bhi product-jaisi objects ki array dhoondo (BFS, depth limited).
  const seen=new Set<any>(); const queue:[any,number][]=[[root,0]];
  while(queue.length){
    const [v,d]=queue.shift()!;
    if(!v||typeof v!=="object"||seen.has(v)||d>6) continue;
    seen.add(v);
    if(Array.isArray(v)){
      if(v.length&&v.some(x=>x&&typeof x==="object"&&
        pick(x,["title","product_title","subject","itemId","item_id","product_id","targetSalePrice","sale_price"])))
        return v;
      v.forEach(x=>queue.push([x,d+1]));
    }else Object.values(v).forEach(x=>queue.push([x,d+1]));
  }
  return [];
}
function aliSign(params:Record<string,string>,secret:string){
  const base=Object.keys(params).sort().map(x=>x+params[x]).join("");
  return crypto.createHash("md5").update(secret+base+secret).digest("hex").toUpperCase();
}
export async function aliCall(method:string, extra:Record<string,string>, tries=2, timeoutMs=8000){
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret) return null;
  const params:Record<string,string>={method,app_key:k.appKey,
    timestamp:new Date().toISOString().slice(0,19).replace("T"," "),format:"json",v:"2.0",sign_method:"md5",
    ...(k.accessToken?{session:k.accessToken}:{}),...extra};
  params.sign=aliSign(params,k.appSecret);
  return getJSON("https://api-sg.aliexpress.com/sync?"+new URLSearchParams(params), tries, timeoutMs);
}

export async function searchAliExpress(q:string,page:number,size:number,sort="",fallback=false,categoryId="",country="PK"):Promise<RemotePage>{
  const key=`ali|v8|${q}|${page}|${size}|${sort}|${fallback}|${categoryId}|${country}`;
  const hit=pageCache.get(key);
  const age=hit?Date.now()-hit.at:Infinity;
  if(hit && age<PAGE_TTL) return hit.data;
  if(hit && age<PAGE_STALE_MS){
    // Purana do, peeche refresh (dedupe ke sath) — user ko intezar nahi.
    if(!inflight.has(key)){
      const job=fetchAliExpressPage(q,page,size,sort,fallback,categoryId,country)
        .catch(()=>hit.data).finally(()=>inflight.delete(key));
      inflight.set(key,job);
    }
    return hit.data;
  }
  // Cache nahi ya bohat purana: dedupe karke fresh lao; fail ho to purana.
  if(!inflight.has(key)){
    const job=fetchAliExpressPage(q,page,size,sort,fallback,categoryId,country)
      .then(data=>{
        if(!data.products.length && hit && hit.data.products.length) return hit.data;
        return data;
      })
      .catch(()=>hit?hit.data:{products:[],total:null,status:lastStatus})
      .finally(()=>inflight.delete(key));
    inflight.set(key,job);
  }
  return inflight.get(key)!;
}

async function fetchAliExpressPage(q:string,page:number,size:number,sort="",fallback=false,categoryId="",country="PK"):Promise<RemotePage>{
  await refreshMarkup();
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret){
    lastStatus={supplier:"aliexpress",connected:false,products:0,priced:0,
      error:"AliExpress App Key/Secret not saved — Boss Cloudflare secrets mein paste karein"};
    return {products:[],total:null,status:lastStatus};
  }
  const key=`ali|v8|${q}|${page}|${size}|${sort}|${fallback}|${categoryId}|${country}`;
  const ctx=await localeCtx(country);
  const feed=!q&&!categoryId&&!fallback;
  const aliSort:Record<string,string>={deals:"min_price,asc","price-asc":"min_price,asc","price-desc":"max_price,desc",
    trending:"orders,desc",rating:"evaluation_rate,desc"};
  // Homepage feed: "hot products" total sirf ~11 deta tha. Broad keywords
  // page ke hisaab se rotate — har page bhara aur mukhtalif milega.
  const FEED_KEYWORDS=["phone accessories","wireless earbuds","smart watch","shoes","home gadgets",
    "beauty essentials","kitchen gadgets","led lights","backpack","sunglasses","water bottle",
    "hair dryer","yoga mat","toy car","wall clock","desk lamp","winter gloves","pet supplies"];
  // Feed variety: aadhe pages keyword, aadhe asal top-category naam rotate —
  // homepage par har page mukhtalif qisam ke products dikhenge.
  // Feed har side se: broad keywords, top+deep categories (9k sync se),
  // aur supplier feed names — page ke hisaab se rotate, poora catalog
  // explore hota hai, sirf chand keywords par nahi rukta.
  const allCats=catList();
  const feedPool=[...FEED_KEYWORDS,
    ...allCats.filter(c=>(c.depth??0)<=1).map(c=>c.name),
    ...allCats.filter(c=>(c.depth??0)>=2).map(c=>c.name),
    ...feedNames.map(f=>f.name.replace(/[_-]+/g," "))];
  const feedPick=feed&&feedPool.length
    ? feedPool[(Math.max(page,1)-1)%feedPool.length]
    : FEED_KEYWORDS[(Math.max(page,1)-1)%FEED_KEYWORDS.length];
  const keyword=(q||feedPick).slice(0,200);
  const r=await aliCall("aliexpress.ds.text.search",{
    keyWord:keyword,local:"en_US",countryCode:ctx.country,currency:ctx.currency,
    ...(aliSort[sort]?{sortBy:aliSort[sort]}:{sortBy:"orders,desc"}),
    pageIndex:String(page),pageSize:String(Math.min(Math.max(size,1),50))},1,7000);
  const wrap=r?.data?.aliexpress_ds_text_search_response||r?.data;
  const result=wrap?.data||wrap?.result||wrap;
  const err=r?.data?.error_response;
  if((err||!result)&&feed) return searchAliExpress(q,page,size,sort,true,categoryId,country);
  if(err||!result){
    const stale=pageCache.get(key);
    if(stale && stale.data.products.length) return stale.data; // 429/error par purana
    lastStatus={supplier:"aliexpress",connected:false,products:0,priced:0,
      error:err?`${err.code||"AliExpress error"}: ${err.msg||""}`.trim():(wrap?.resultMsg||wrap?.result_msg||"AliExpress authorization token chahiye")};
    return {products:[],total:null,status:lastStatus};
  }
  const list=extractProductList(result);
  const mapped=list.map((p:any)=>aliRow(p,"Museshop",ctx));
  const seenIds=new Set<string>();
  let products:Product[]=mapped.filter(p=>{
    if(p.priceCents<=0||!p.externalId||seenIds.has(p.id)) return false;
    if(isHaramText(`${p.name} ${p.category}`)) return false;
    seenIds.add(p.id); return true;
  });
  const totalRaw=pick(result,["totalCount","total_record_count","total_count","total","recordCount","count"])
    ??pick(wrap,["totalCount","total_record_count","total_count","total"]);
  const total=totalRaw!=null&&Number.isFinite(Number(totalRaw))?Number(totalRaw):null;
  products=await applyFreightCache(products,ctx.country);
  indexProducts(products);
  // Products se mili categories isolate marne se pehle D1 mein jama karo
  // (throttle: 60s mein ek dafa, kam az kam 10 nayi hon tab).
  if(pendingProductCats.size>=10 && Date.now()-lastProductCatFlushAt>60_000){
    lastProductCatFlushAt=Date.now();
    await flushProductCategories().catch(()=>0);
  }
  lastSyncedAt=new Date().toISOString();
  // Debug: products 0 hon to sirf raw KEYS (values kabhi nahi, secret kabhi nahi).
  let debug="";
  if(!products.length){
    const first=list[0]&&typeof list[0]==="object"?list[0]:null;
    const droppedPrice=mapped.filter(p=>p.priceCents<=0).length;
    const droppedNoId=mapped.filter(p=>!p.externalId).length;
    debug=` raw=${list.length} droppedPrice=${droppedPrice} droppedNoId=${droppedNoId}`+
      (first?` rawKeys=[${Object.keys(first).slice(0,40).join(",")}]`
        :` resultKeys=[${result&&typeof result==="object"?Object.keys(result).slice(0,40).join(","):""}]`);
  }
  lastStatus={supplier:"aliexpress",connected:true,products:products.length,priced:products.length,remoteTotal:total,
    detail:`AliExpress live page ${page} "${keyword}" — ${products.length} products, total ${total??"?"}${debug}`};
  const data:RemotePage={products,total,status:lastStatus};
  // Khaali page kabhi cache nahi — warna ek dafa ka khaali jawab
  // (supplier hiccup / ghalat spelling) ghanton search ko khaali rakhta hai.
  if(products.length){
    if(pageCache.size>=PAGE_CACHE_MAX) pageCache.delete(pageCache.keys().next().value as string);
    pageCache.set(key,{at:Date.now(),data});
  }
  return data;
}

export type AliCategory = { id:string; name:string; parentId:string; depth?:number; source?:string };
export type CategoryBatchDebug = { at:string; calls:number; failures:number; added:number;
  modes:Record<string,{calls:number;raw:number;direct:number;added:number;errors:number;firstError?:string}>;
  sample?:{id:string;name?:string;mode:string;rawCount:number;directChildren:number;added:number;error?:string};
  fullTree?:boolean; harvestedKeywords?:number };
export type AliCategoriesResult = { categories:AliCategory[]; total:number; connected:boolean;
  error?:string; deep?:boolean; syncing?:boolean; topTotal?:number;
  lastSyncAt?:string|null; complete?:boolean; pendingExpand?:number;
  syncDebug?:{ lastBatch:CategoryBatchDebug|null; fullTreeAt:string|null;
    productCat:{rowsSeen:number;rowsWithCatId:number;merged:number;pending:number;lastCatKeys:string[]} } };
export type CategorySyncReport = { total:number; topTotal:number; expanded:number;
  pendingExpand:number; complete:boolean; calls:number; failures:number;
  added:number; backoffUntil:string|null; lastBatchAt:string|null; lastSyncAt:string|null;
  debug?:CategoryBatchDebug|null };
export type FeedName = { name:string; productCount:number|null };
// Categories DEEP SYNC (Boss: 9k+ categories sab ek sath, har side se):
// supplier ka pehla jawab sirf 547 deta hai (live verify 2026-12-30), asal
// kul tadaad hazaron mein hai. Is liye:
//  1) Har category ko parent bana kar uske bachay recursively (BFS).
//  2) Jo mil jaye wo D1 table `categories` mein jama — isolate mare ya
//     deploy ho, sync wahi se aage barhta hai, shuru se kabhi nahi.
//  3) Automation har run mein agla batch expand karta hai (rate-limit safe:
//     chhota batch, concurrency 4, 429/error par backoff, hammer kabhi nahi).
//  4) Products se milne walay category id/name aur feed names bhi merge.
// Count hamesha asal fetched count hai — fake 9k kabhi nahi likha jata;
// jitna sync hua utna hi count, baaki pendingExpand mein saaf dikhta hai.
const CATEGORY_MAX_DEPTH = 6;
const CATEGORY_CONCURRENCY = 4;
type CatRow = AliCategory & { expanded:number }; // 0=nahi,1=parent-mode,2=mukammal
const catStore = new Map<string,CatRow>();
let catLoadedAt = 0;               // D1 se aakhri load
let catLoadedUpdatedAt = 0;        // incremental load ka watermark
let catInflight: Promise<CategorySyncReport>|null = null;
let catState: Record<string,string> = {};
let feedNames: FeedName[] = [];
let feedNamesAt = 0;
const pendingProductCats = new Map<string,AliCategory>();
let productCatsMerged = 0;
let productRowsSeen = 0, productRowsWithCatId = 0;
let lastProductCatKeys: string[] = [];
let lastProductCatFlushAt = 0;

function catDepths(): Map<string,number> {
  const depth = new Map<string,number>();
  const of = (c:CatRow, seen=new Set<string>()):number => {
    if (depth.has(c.id)) return depth.get(c.id)!;
    if (!c.parentId || c.parentId==="0" || seen.has(c.id)) { depth.set(c.id,0); return 0; }
    const parent = catStore.get(c.parentId);
    if (!parent) { depth.set(c.id,1); return 1; }
    seen.add(c.id);
    const d = of(parent,seen)+1; depth.set(c.id,d); return d;
  };
  for (const c of catStore.values()) of(c);
  return depth;
}
function catList(): AliCategory[] {
  const depths = catDepths();
  return [...catStore.values()]
    .map(c=>({id:c.id,name:c.name,parentId:c.parentId,depth:depths.get(c.id)??0,source:c.source}))
    .sort((a,b)=>(a.depth!-b.depth!)||a.name.localeCompare(b.name));
}
function pendingExpandIds(): string[] {
  const depths = catDepths();
  return [...catStore.values()]
    .filter(c=>c.expanded<2 && (depths.get(c.id)??9)<CATEGORY_MAX_DEPTH)
    // expanded=1 (pehla mode ho chuka) pehle finish karo: warna har category
    // 2 calls leti hai aur pending 547 par atka dikhta hai jabke batch chal
    // raha hota hai (live masla 2026-12-30).
    .sort((a,b)=>((depths.get(a.id)??9)-(depths.get(b.id)??9))||b.expanded-a.expanded)
    .map(c=>c.id);
}

// --- D1 persistence (categories + sync state) ---
let catTablesReady: Promise<boolean>|null = null;
async function catDb(): Promise<any|null> {
  try {
    const db = await getD1Raw();
    if (!db) return null;
    if (!catTablesReady) catTablesReady = (async()=>{
      try {
        const stmts = [
          db.prepare(`CREATE TABLE IF NOT EXISTS categories (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, parent_id TEXT NOT NULL DEFAULT '0',
            source TEXT NOT NULL DEFAULT 'api', expanded INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL)`),
          db.prepare(`CREATE TABLE IF NOT EXISTS category_sync_state (
            key TEXT PRIMARY KEY, value TEXT NOT NULL)`),
        ];
        if (db.batch) await db.batch(stmts); else for (const s of stmts) await s.run();
        return true;
      } catch { catTablesReady=null; return false; }
    })();
    return (await catTablesReady) ? db : null;
  } catch { return null; }
}
async function loadCategoriesFromD1(force=false): Promise<boolean> {
  if (!force && catLoadedAt && Date.now()-catLoadedAt < 5*60_000) return catStore.size>0;
  const db = await catDb(); if (!db) return false;
  try {
    // Force load par bhi poori table nahi: sirf watermark ke baad badli
    // rows (doosre isolate ka batch) — 9k categories par bhi sasta rahe.
    const since = catLoadedAt ? Math.max(0,catLoadedUpdatedAt-1000) : 0;
    const rows = await db.prepare(
      "SELECT id,name,parent_id,source,expanded,updated_at FROM categories WHERE updated_at>=? ORDER BY updated_at")
      .bind(since).all();
    for (const r of rows?.results||[]) {
      const id=String(r.id);
      catLoadedUpdatedAt=Math.max(catLoadedUpdatedAt,Number(r.updated_at)||0);
      if (!catStore.has(id)) catStore.set(id,{id,name:String(r.name),
        parentId:String(r.parent_id||"0"),source:String(r.source||"api"),
        expanded:Number(r.expanded)||0});
      else { const cur=catStore.get(id)!;
        cur.name=String(r.name);
        if ((!cur.parentId||cur.parentId==="0") && String(r.parent_id||"0")!=="0")
          cur.parentId=String(r.parent_id);
        cur.expanded=Math.max(cur.expanded,Number(r.expanded)||0); }
    }
    const st = await db.prepare("SELECT key,value FROM category_sync_state").all();
    for (const r of st?.results||[]) catState[String(r.key)] = String(r.value);
    if (catState.feed_names) { try { feedNames = JSON.parse(catState.feed_names); } catch {} }
    feedNamesAt = Number(catState.feed_names_at||0);
    productCatsMerged = Number(catState.product_cats_merged||0);
    catLoadedAt = Date.now();
    return catStore.size>0;
  } catch { return false; }
}
async function persistCategories(rows:CatRow[]) {
  if (!rows.length) return;
  const db = await catDb(); if (!db) return;
  const now = Date.now();
  try {
    for (let i=0;i<rows.length;i+=40) {
      const chunk = rows.slice(i,i+40);
      const stmts = chunk.map(c=>db.prepare(
        `INSERT INTO categories (id,name,parent_id,source,expanded,updated_at)
         VALUES (?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name,
           parent_id=CASE WHEN categories.parent_id='0' AND excluded.parent_id<>'0'
             THEN excluded.parent_id ELSE categories.parent_id END,
           expanded=MAX(categories.expanded,excluded.expanded),
           updated_at=excluded.updated_at`)
        .bind(c.id,c.name,c.parentId||"0",c.source||"api",c.expanded,now));
      if (db.batch) await db.batch(stmts); else for (const s of stmts) await s.run();
    }
  } catch { /* D1 fail ho to memory store chalega, agli dafa phir persist */ }
}
async function persistCatState(patch:Record<string,string>) {
  Object.assign(catState,patch);
  const db = await catDb(); if (!db) return;
  try {
    const stmts = Object.entries(patch).map(([k,v])=>db.prepare(
      `INSERT INTO category_sync_state (key,value) VALUES (?,?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value`).bind(k,v));
    if (db.batch) await db.batch(stmts); else for (const s of stmts) await s.run();
  } catch {}
}

// Products se category id/name: aliRow har row se uthata hai, yahan merge.
export function noteProductCategory(id:string,name:string,parentId="0") {
  id=String(id||"").replace(/[^0-9]/g,""); name=String(name||"").trim().slice(0,120);
  if (!id || !name || /aliexpress/i.test(name) || isHaramText(name)) return;
  if (catStore.has(id) || pendingProductCats.size>2000) return;
  pendingProductCats.set(id,{id,name,parentId:String(parentId||"0"),source:"product"});
}
async function flushProductCategories(): Promise<number> {
  if (!pendingProductCats.size) return 0;
  const added:CatRow[] = [];
  for (const c of pendingProductCats.values()) {
    if (catStore.has(c.id)) continue;
    const row:CatRow = {...c,expanded:0};
    catStore.set(c.id,row); added.push(row);
  }
  pendingProductCats.clear();
  if (added.length) {
    productCatsMerged += added.length;
    await persistCategories(added);
    await persistCatState({product_cats_merged:String(productCatsMerged)});
  }
  return added.length;
}

function parseCategories(root:any, into:Map<string,AliCategory>){
  const walk=(v:any)=>{
    if(!v||typeof v!=="object") return;
    if(Array.isArray(v)){ v.forEach(walk); return; }
    const id=v.category_id??v.categoryId, name=v.category_name??v.categoryName;
    if(id!=null&&name&&!isHaramText(String(name))&&!into.has(String(id)))
      into.set(String(id),{id:String(id),name:String(name),
        parentId:String(v.parent_category_id??v.parentCategoryId??"0")});
    Object.values(v).forEach(walk);
  };
  walk(root);
  return into;
}
// Ek category ke bachay. Pehle parent_category_id mode; kuch naya na mile to
// agli dafa category_id mode (supplier kabhi ek param ignore kar deta hai —
// 547 par rukne ki ek wajah yahi thi). Error alag wapas, taake backoff lage.
async function fetchCategoryChildren(parentId:string, mode:0|1|2, timeoutMs=6000):
  Promise<{children:AliCategory[];rawCount:number;directChildren:number;roots:number;error?:string}> {
  // ds.category.get params (docs): parent_category_id | category_id, language.
  // Mode 0=parent_category_id, 1=category_id, 2=kuch nahi (sirf debug:
  // supplier param ignore karke poora tree deta hai ya nahi, ye jaanchna).
  const r=await aliCall("aliexpress.ds.category.get",
    mode===0?{parent_category_id:parentId,language:"en"}
    :mode===1?{category_id:parentId,language:"en"}
            :{language:"en"},1,timeoutMs);
  if(!r) return {children:[],rawCount:0,directChildren:0,roots:0,error:"no-keys"};
  const err=r.data?.error_response;
  if(err) return {children:[],rawCount:0,directChildren:0,roots:0,
    error:`${err.code||"error"}: ${err.msg||""}`.trim()};
  const root=r.data?.aliexpress_ds_category_get_response?.resp_result?.result
    ||r.data?.aliexpress_ds_category_get_response?.result||r.data;
  const found=parseCategories(root,new Map());
  const children=[...found.values()].filter(c=>c.id!==parentId);
  return {children,rawCount:found.size,
    directChildren:children.filter(c=>c.parentId===parentId).length,
    roots:children.filter(c=>!c.parentId||c.parentId==="0").length};
}
async function seedCategories(timeoutMs=6000): Promise<number> {
  const {children,error} = await fetchCategoryChildren("0",0,timeoutMs);
  if (error || !children.length) return 0;
  const added:CatRow[] = [];
  for (const c of children) if (!catStore.has(c.id)) {
    const row:CatRow={...c,source:"api",expanded:0};
    catStore.set(c.id,row); added.push(row);
  }
  await persistCategories(added);
  return added.length;
}

// Ek batch expand karo (automation + categories API ka awaited chhota
// batch). maxCalls supplier calls ki hadd hai; budgetMs ho to us se zyada
// nayi wave shuru nahi hoti. Har wave ke baad progress D1 mein save hai —
// isolate beech mein mar bhi jaye to expanded flags/bachay zaya nahi hote
// (pehle persist sirf batch ke aakhir mein tha, yahi 547 par phansne ki
// wajah thi). 429/rate error par foran ruk kar backoff state mein save.
export async function expandCategoryBatch(maxCalls=48,
  opts:{budgetMs?:number;fetchTimeoutMs?:number}={}): Promise<CategorySyncReport> {
  const report=():CategorySyncReport=>{
    const pending=pendingExpandIds().length;
    return { total:catStore.size,
      topTotal:[...catStore.values()].filter(c=>!c.parentId||c.parentId==="0"||!catStore.has(c.parentId)).length,
      expanded:[...catStore.values()].filter(c=>c.expanded>=2).length,
      pendingExpand:pending, complete:catStore.size>0&&pending===0,
      calls:0, failures:0, added:0,
      backoffUntil:catState.backoff_until?new Date(Number(catState.backoff_until)).toISOString():null,
      lastBatchAt:catState.last_batch_at?new Date(Number(catState.last_batch_at)).toISOString():null,
      lastSyncAt:catState.last_sync_at?new Date(Number(catState.last_sync_at)).toISOString():null,
      debug:(()=>{ try{return catState.last_batch_debug?JSON.parse(catState.last_batch_debug):null;}catch{return null;} })() };
  };
  if (catInflight) return catInflight;
  const job=(async():Promise<CategorySyncReport>=>{
    const startedAt=Date.now();
    const budgetMs=opts.budgetMs||0;
    const remainingMs=()=>budgetMs?budgetMs-(Date.now()-startedAt):Infinity;
    const out=report();
    const k=readKeys().aliexpress||{};
    if(!k.appKey||!k.appSecret) return out;
    await loadCategoriesFromD1(!!budgetMs).catch(()=>false);
    out.added += await flushProductCategories().catch(()=>0);
    if (!catStore.size) out.added += await seedCategories(
      Math.min(opts.fetchTimeoutMs||6000,Math.max(800,remainingMs()-300))).catch(()=>0);
    const backoffUntil=Number(catState.backoff_until||0);
    if (Date.now()<backoffUntil) return {...report(),added:out.added};
    let calls=0, failures=0, added=out.added, persistedCalls=0;
    const touched=new Map<string,CatRow>();
    const dbg:CategoryBatchDebug={at:new Date().toISOString(),calls:0,failures:0,added:0,modes:{}};
    const modeStat=(m:string)=>dbg.modes[m]||(dbg.modes[m]={calls:0,raw:0,direct:0,added:0,errors:0});
    // Har wave ka progress foran D1 mein — batch adhoora reh jaye tab bhi
    // agli call wahi se aage barhti hai, wahi categories dobara nahi.
    const persistProgress=async()=>{
      const hadProgress=touched.size>0;
      if (hadProgress) { await persistCategories([...touched.values()]); touched.clear(); }
      const now=Date.now();
      await persistCatState({last_batch_at:String(now),
        last_batch_debug:JSON.stringify(dbg).slice(0,3000),
        ...(hadProgress?{last_sync_at:String(now)}:{}),
        total:String(catStore.size),
        calls_total:String(Number(catState.calls_total||0)+(calls-persistedCalls)),
        ...(Date.now()>=Number(catState.backoff_until||0)?{backoff_until:"0"}:{})});
      persistedCalls=calls;
    };
    while (calls<maxCalls) {
      if (remainingMs()<700) break; // time budget khatam — agli call aage barhegi
      const queue=pendingExpandIds().slice(0,Math.min(CATEGORY_CONCURRENCY,maxCalls-calls));
      if (!queue.length) break;
      const waveTimeout=Math.min(opts.fetchTimeoutMs||6000,
        Math.max(700,remainingMs()-300));
      const results=await Promise.all(queue.map(async id=>{
        const row=catStore.get(id)!;
        const mode=(row.expanded===0?0:1) as 0|1;
        return {id,row,mode,...await fetchCategoryChildren(id,mode,waveTimeout).catch(
          ()=>({children:[] as AliCategory[],rawCount:0,directChildren:0,roots:0,error:"fetch-fail"}))};
      }));
      calls+=queue.length;
      let batchFailures=0, rateLimited=false;
      for (const res of results) {
        const ms=modeStat(res.mode===0?"parent_category_id":"category_id");
        ms.calls++; ms.raw+=res.rawCount; ms.direct+=res.directChildren;
        if(!dbg.sample) dbg.sample={id:res.id,name:res.row.name,
          mode:res.mode===0?"parent_category_id":"category_id",
          rawCount:res.rawCount,directChildren:res.directChildren,added:0,error:res.error};
        if (res.error) { failures++; batchFailures++; ms.errors++;
          if(!ms.firstError) ms.firstError=res.error.slice(0,200);
          if (/429|rate|limit|frequency|too many/i.test(res.error)) rateLimited=true;
          continue; }
        // Poora tree ek jawab mein: bohat si roots + bara raw count matlab
        // supplier parent param ignore karke saari categories de raha hai.
        // Tab har category ke bachay isi jawab mein hain — sab expanded=2,
        // pending sach mein 0, count jitna supplier ne diya utna hi asal.
        const fullTree=res.rawCount>=100&&res.roots>=5;
        let newChildren=0;
        for (const child of res.children) {
          const existing=catStore.get(child.id);
          if (existing) {
            // Parent link sirf khaali (0) ho tab bharo, overwrite kabhi nahi.
            if((!existing.parentId||existing.parentId==="0")
                &&child.parentId&&child.parentId!=="0"){
              existing.parentId=child.parentId; touched.set(child.id,existing);
            }
            continue;
          }
          if (!fullTree&&child.parentId!=="0"&&child.parentId!==""&&child.parentId!==res.id) continue;
          const row:CatRow={id:child.id,name:child.name,
            parentId:fullTree?(child.parentId||"0"):res.id,
            source:"api",expanded:0};
          catStore.set(child.id,row); touched.set(child.id,row);
          newChildren++; added++; ms.added++;
          if(dbg.sample&&dbg.sample.id===res.id) dbg.sample.added=newChildren;
        }
        if (fullTree) {
          dbg.fullTree=true;
          for (const row of catStore.values())
            if(row.expanded<2){ row.expanded=2; touched.set(row.id,row); }
          await persistCatState({full_tree_at:String(Date.now()),
            full_tree_total:String(catStore.size)});
        } else {
          // Ek hi pass mein mukammal: naye bachay mile YA jawab mein iske
          // asal bachay (parentId=id) pehle se maujood thay. Doosra mode
          // sirf tab jab jawab khaali/ajnabi ho — warna har category par
          // 2 calls aur pending atka dikhta hai.
          res.row.expanded=(newChildren>0||res.directChildren>0)?2:(res.mode===0?1:2);
          touched.set(res.id,res.row);
        }
      }
      dbg.calls=calls; dbg.failures=failures; dbg.added=added;
      await persistProgress();
      if (rateLimited || batchFailures===queue.length) {
        const waitMs = rateLimited?15*60_000:5*60_000;
        await persistCatState({backoff_until:String(Date.now()+waitMs),
          last_error:results.find(r=>r.error)?.error?.slice(0,200)||"batch-fail"});
        break; // supplier ko hammer nahi — backoff ke baad phir chalega
      }
      if (calls<maxCalls && remainingMs()>900)
        await new Promise(s=>setTimeout(s,150));
    }
    if (touched.size || (calls>persistedCalls)) await persistProgress();
    // Har side se sync: bare batch (automation/admin) par broad keywords
    // rotate karke products se category id/name bhi jama karo — categories
    // API ke 547 se aage barhne ka asal rasta yahi hai.
    if (maxCalls>=40 && Date.now()>=Number(catState.backoff_until||0)) {
      const HARVEST=["phone accessories","women dress","men shoes","kitchen gadgets",
        "beauty essentials","home decor","baby toys","pet supplies","car accessories",
        "sports equipment","jewelry","watches","bags","sunglasses","hair care",
        "skin care","office supplies","garden tools","fishing","camping gear",
        "baby clothes","women shoes","men jacket","kids toys","led lights",
        "smart watch","wireless earbuds","phone case","makeup","perfume",
        "kitchen tools","bathroom accessories","bedding","curtains","wall art",
        "fitness equipment","yoga","cycling","motorcycle accessories","tools"];
      const start=Number(catState.harvest_index||0)%HARVEST.length;
      const picks=Array.from({length:8},(_,i)=>HARVEST[(start+i)%HARVEST.length]);
      for(let i=0;i<picks.length;i+=CATEGORY_CONCURRENCY)
        await Promise.all(picks.slice(i,i+CATEGORY_CONCURRENCY)
          .map(kw=>searchAliExpress(kw,1,50,"trending").catch(()=>null)));
      dbg.harvestedKeywords=picks.length;
      const merged=await flushProductCategories().catch(()=>0);
      added+=merged; dbg.added=added;
      await persistCatState({harvest_index:String(start+picks.length),
        last_batch_debug:JSON.stringify(dbg).slice(0,3000)});
    }
    return {...report(),calls,failures,added,debug:dbg};
  })().catch(()=>report()).finally(()=>{ catInflight=null; });
  catInflight=job;
  return job;
}

// Feed names (ds.feedname.get): promo feeds + unke asal product counts.
// Homepage feed rotation aur admin sync status mein use hote hain.
export async function syncFeedNames(force=false): Promise<FeedName[]> {
  if (!force && feedNames.length && Date.now()-feedNamesAt<6*3600_000) {
    await mergeFeedCollections().catch(()=>0); return feedNames; }
  await loadCategoriesFromD1().catch(()=>false);
  if (!force && feedNames.length && Date.now()-feedNamesAt<6*3600_000) {
    await mergeFeedCollections().catch(()=>0); return feedNames; }
  const r=await aliCall("aliexpress.ds.feedname.get",{},1,8000).catch(()=>null);
  if (!r || r.data?.error_response) return feedNames;
  const found=new Map<string,FeedName>();
  const walk=(v:any)=>{
    if(!v||typeof v!=="object") return;
    if(Array.isArray(v)){ v.forEach(walk); return; }
    const name=v.feed_name??v.feedName??v.name;
    if(name&&typeof name==="string"&&name.length>2&&name.length<120&&!isHaramText(name)){
      const count=Number(v.product_count??v.productCount??v.count??v.total);
      if(!found.has(name)) found.set(name,{name,
        productCount:Number.isFinite(count)&&count>0?count:null});
    }
    Object.values(v).forEach(walk);
  };
  walk(r.data);
  if (found.size) {
    feedNames=[...found.values()].slice(0,200);
    feedNamesAt=Date.now();
    await persistCatState({feed_names:JSON.stringify(feedNames),
      feed_names_at:String(feedNamesAt)});
    await mergeFeedCollections().catch(()=>0);
  }
  return feedNames;
}
export function getFeedNames(): FeedName[] { return feedNames; }
// Feed names collections ban kar categories mein merge hon (source=feed,
// expanded=2 taake expand queue mein na jayen). Naam asal supplier feed ka
// hai, id slug hai — tap par naam keyword search se products aate hain.
async function mergeFeedCollections(): Promise<number> {
  if (!feedNames.length) return 0;
  const added:CatRow[]=[];
  for (const f of feedNames) {
    const slug=f.name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60);
    if(!slug) continue;
    const id=`feed-${slug}`;
    if(catStore.has(id)) continue;
    const name=f.name.replace(/[_-]+/g," ").trim().slice(0,120);
    if(!name||isHaramText(name)) continue;
    const row:CatRow={id,name,parentId:"0",source:"feed",expanded:2};
    catStore.set(id,row); added.push(row);
  }
  if(added.length) await persistCategories(added);
  return added.length;
}

// Debug: ek category par teeno param modes ka asal jawab (raw count,
// direct bachay, roots, error, sample). Secret kabhi nahi — category
// naam/id public data hai. Parent live par ?debug=1&id=3 se check karega
// ke Apparel (id 3) ke bachay kis param se aate hain.
export async function debugCategoryModes(id="3") {
  await loadCategoriesFromD1(true).catch(()=>false);
  const modes=[];
  for (const [mode,label] of [[0,"parent_category_id"],[1,"category_id"],[2,"none"]] as const) {
    const r=await fetchCategoryChildren(id,mode,6000)
      .catch(()=>({children:[] as AliCategory[],rawCount:0,directChildren:0,roots:0,error:"fetch-fail"}));
    modes.push({mode:label,rawCount:r.rawCount,directChildren:r.directChildren,
      roots:r.roots,error:r.error||null,
      sample:r.children.slice(0,5).map(c=>({id:c.id,name:c.name,parentId:c.parentId}))});
  }
  return { id, name:catStore.get(id)?.name||null, modes,
    store:{ total:catStore.size, pendingExpand:pendingExpandIds().length,
      expanded:[...catStore.values()].filter(c=>c.expanded>=2).length,
      halfExpanded:[...catStore.values()].filter(c=>c.expanded===1).length },
    productCat:{ rowsSeen:productRowsSeen, rowsWithCatId:productRowsWithCatId,
      merged:productCatsMerged, pending:pendingProductCats.size,
      lastCatKeys:lastProductCatKeys },
    lastBatch:(()=>{ try{return catState.last_batch_debug?JSON.parse(catState.last_batch_debug):null;}catch{return null;} })(),
    fullTreeAt:catState.full_tree_at?new Date(Number(catState.full_tree_at)).toISOString():null,
    backoffUntil:Number(catState.backoff_until||0)>Date.now()
      ?new Date(Number(catState.backoff_until)).toISOString():null,
    lastError:catState.last_error||null };
}

// Admin/automation sync status — asal numbers, customer ko kabhi nahi.
export async function categorySyncStatus() {
  await loadCategoriesFromD1().catch(()=>false);
  const depths=catDepths();
  const byDepth:Record<string,number>={}; const bySource:Record<string,number>={};
  for (const c of catStore.values()) {
    const d=String(depths.get(c.id)??0); byDepth[d]=(byDepth[d]||0)+1;
    bySource[c.source||"api"]=(bySource[c.source||"api"]||0)+1;
  }
  const pending=pendingExpandIds().length;
  return {
    categoriesTotal:catStore.size,
    topCategories:[...catStore.values()]
      .filter(c=>!c.parentId||c.parentId==="0"||!catStore.has(c.parentId)).length,
    byDepth, bySource,
    expanded:[...catStore.values()].filter(c=>c.expanded>=2).length,
    pendingExpand:pending,
    complete:catStore.size>0&&pending===0,
    syncing:!!catInflight,
    lastSyncAt:catState.last_sync_at?new Date(Number(catState.last_sync_at)).toISOString():null,
    lastBatchAt:catState.last_batch_at?new Date(Number(catState.last_batch_at)).toISOString():null,
    backoffUntil:Number(catState.backoff_until||0)>Date.now()
      ?new Date(Number(catState.backoff_until)).toISOString():null,
    lastError:catState.last_error||null,
    supplierCallsTotal:Number(catState.calls_total||0),
    productCategoriesMerged:productCatsMerged,
    productCat:{ rowsSeen:productRowsSeen, rowsWithCatId:productRowsWithCatId,
      pending:pendingProductCats.size, lastCatKeys:lastProductCatKeys },
    lastBatch:(()=>{ try{return catState.last_batch_debug?JSON.parse(catState.last_batch_debug):null;}catch{return null;} })(),
    fullTreeAt:catState.full_tree_at?new Date(Number(catState.full_tree_at)).toISOString():null,
    fullTreeTotal:Number(catState.full_tree_total||0)||null,
    feeds:feedNames,
    feedCount:feedNames.length,
    // Feed product counts ka jama — overlap hota hai, kul catalog NAHI hai.
    feedProductsSum:feedNames.reduce((s,f)=>s+(f.productCount||0),0),
    feedNamesAt:feedNamesAt?new Date(feedNamesAt).toISOString():null,
  };
}

function categoriesResult(connected=true,error?:string):AliCategoriesResult{
  const data=catList();
  const ids=new Set(data.map(c=>c.id));
  return { categories:data, total:data.length, connected, error,
    deep:data.length>0, syncing:!!catInflight,
    topTotal:data.filter(c=>!c.parentId||c.parentId==="0"||!ids.has(c.parentId)).length,
    lastSyncAt:catState.last_sync_at?new Date(Number(catState.last_sync_at)).toISOString():null,
    complete:data.length>0&&pendingExpandIds().length===0,
    pendingExpand:pendingExpandIds().length,
    syncDebug:{ lastBatch:(()=>{ try{return catState.last_batch_debug?JSON.parse(catState.last_batch_debug):null;}catch{return null;} })(),
      fullTreeAt:catState.full_tree_at?new Date(Number(catState.full_tree_at)).toISOString():null,
      productCat:{ rowsSeen:productRowsSeen, rowsWithCatId:productRowsWithCatId,
        merged:productCatsMerged, pending:pendingProductCats.size,
        lastCatKeys:lastProductCatKeys } } };
}
export async function getAliCategories(waitMs=4000,
  opts:{awaitBatchCalls?:number;batchBudgetMs?:number}={}):Promise<AliCategoriesResult>{
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret)
    return {categories:[],total:0,connected:false,
      error:"AliExpress keys not saved — categories keys ke baad live aayengi"};
  await loadCategoriesFromD1(!!opts.awaitBatchCalls).catch(()=>false);
  const needsSync=!catStore.size||pendingExpandIds().length>0;
  // Pehle yahan `void expandCategoryBatch(...)` background mein chalta tha:
  // Workers par jawab bhejte hi isolate mar jata tha, batch kabhi persist
  // nahi hota tha aur count 547 par phansa raha (syncing:true ke sath).
  // Ab categories API jawab se PEHLE chhota batch await karti hai (time
  // budget ke andar), taake har page/API call par sync asal mein aage
  // barhe. Backoff mein ho to supplier ko bilkul call nahi hoti.
  if (needsSync && opts.awaitBatchCalls
      && Date.now()>=Number(catState.backoff_until||0)) {
    const budgetMs=opts.batchBudgetMs||8000;
    await Promise.race([
      expandCategoryBatch(opts.awaitBatchCalls,
        {budgetMs,fetchTimeoutMs:3500}).catch(()=>null),
      new Promise(r=>setTimeout(r,budgetMs+1500)),
    ]);
  }
  if (waitMs>0 && !catStore.size && catInflight)
    await Promise.race([catInflight,new Promise(r=>setTimeout(r,waitMs))]);
  if (catStore.size) return categoriesResult();
  return {categories:[],total:0,connected:false,syncing:!!catInflight,
    error:"AliExpress categories nahi mili — approval check karein"};
}

export async function getLiveCatalog(force=false,country="PK"):Promise<LiveCatalog>{
  if(force) clearCatalogCache();
  const first=await searchAliExpress("",1,50,"",false,"",country);
  return { products:first.products, sources:[first.status], syncedAt:lastSyncedAt||new Date().toISOString(),
    profitPercent:currentPricing.marginMidPercent, fromCache:false, remoteTotal:first.total };
}


// --- Search query samajhna: spelling theek, fazool words hatao ---
// Boss ki misaal: "odies" likha to hoodies milni chahiyein, khaali nahi.
const SPELL_FIX:Record<string,string>={
  odies:"hoodies",hoddie:"hoodie",hoodi:"hoodie",shose:"shoes",shooes:"shoes",
  shooe:"shoe",earbud:"earbuds",earpods:"earbuds",airpods:"earbuds",
  headfone:"headphones",headfones:"headphones",watche:"watch",watches:"watch",
  tshirt:"t-shirt",tshirts:"t-shirt",mobail:"mobile",mobil:"mobile",fone:"phone",
  sunglases:"sunglasses",sunglass:"sunglasses",jens:"jeans",pent:"pants",
  chargar:"charger",cabel:"cable",blutooth:"bluetooth",wirless:"wireless",
  smartwatche:"smart watch",smartwatch:"smart watch",bagg:"bag",bages:"bags",
  dresss:"dress",kurtaas:"kurta",chapal:"sandals",chappal:"sandals",
  joota:"shoes",jootay:"shoes",ghari:"watch",topi:"cap",aink:"sunglasses",
};
const STOP_WORDS=new Set(["the","a","an","for","with","and","or","of","in","on",
  "best","cheap","buy","online","price","pakistan","sale","new","latest","top"]);
export function normalizeSearchQuery(q:string):string{
  return String(q||"").toLowerCase().replace(/[^a-z0-9\s-]/g," ")
    .split(/\s+/).filter(Boolean)
    .map(w=>SPELL_FIX[w]||w).join(" ").trim().slice(0,200);
}
// Results kam hon to halki koshishein: stopwords hatao, phir words kam
// karte jao (sab se lambay/maani walay words pehle rakho).
export function searchVariants(q:string):string[]{
  const base=normalizeSearchQuery(q); if(!base) return [];
  const words=base.split(" ");
  const out:string[]=[]; const seen=new Set([base]);
  const push=(v:string)=>{ v=v.trim(); if(v&&!seen.has(v)){seen.add(v);out.push(v);} };
  const noStop=words.filter(w=>!STOP_WORDS.has(w));
  if(noStop.length&&noStop.length<words.length) push(noStop.join(" "));
  const core=(noStop.length?noStop:words);
  for(let n=core.length-1;n>=1;n--) push(core.slice(0,n).join(" "));
  if(core.length>2) push([...core].sort((a,b)=>b.length-a.length).slice(0,2).join(" "));
  return out.slice(0,4);
}

export const DISCOUNT_BANDS=[{min:5,max:9},{min:10,max:19},{min:20,max:29},{min:30,max:39},{min:40,max:49},{min:50,max:59},{min:60,max:69},{min:70,max:79},{min:80,max:95}] as const;
export async function searchLiveCatalog(opts:{q?:string;category?:string;categoryId?:string;sort?:string;maxPrice?:number;minPrice?:number;minRating?:number;minDiscount?:number;maxDiscount?:number;limit?:number;offset?:number;country?:string}){
  const country=countryInfo(opts.country).code;
  const q=(opts.q||"").trim(); const cat=(opts.category||"").trim();
  // Smart search samajh: Roman Urdu/typo/synonym keyword, qeemat alfaaz
  // (sasta, under 1000) asal price filter, sort/category intent.
  // PKR rakam asal FX rate se USD banti hai.
  // Sonnet HAR search par (ek lafz bhi): call yahin parallel shuru,
  // asal supplier search is ka intezar nahi karti. Jawab 24h cache,
  // fail ho to smart keyword hi chalega.
  const aiPromise=q&&(opts.offset||0)===0
    ?aiUnderstand(q).catch(()=>null):Promise.resolve(null);
  const pkrFx=q?await fxRate("PKR").catch(()=>null):null;
  const understood=q?understandQuery(q,pkrFx?.rate??null):null;
  let sort=opts.sort||"featured";
  if(understood?.sortHint&&sort==="featured") sort=understood.sortHint;
  const max=opts.maxPrice||understood?.maxPriceUsd||0;
  const minPriceUsd=opts.minPrice||understood?.minPriceUsd||0;
  const limit=Math.min(Math.max(opts.limit||48,1),50); // AliExpress page max 50
  const offset=Math.max(opts.offset||0,0);
  const page=Math.floor(offset/limit)+1;
  // Category filter: DS text search categoryId nahi leta, is liye category
  // ka naam keyword mapping se jata hai (id se naam gehre sync se milta hai).
  let catName=cat;
  if(opts.categoryId&&!catName){
    const cats0=await getAliCategories(0).catch(()=>null);
    catName=cats0?.categories.find(c=>c.id===opts.categoryId)?.name||"";
  }
  let normQ=understood?.keyword||normalizeSearchQuery(q);
  let keyword=[normQ,catName].filter(Boolean).join(" ").trim();
  // Gehri pagination: supplier ek search ke sirf pehle 240 pages deta hai
  // (live verify: q=shoes total 38,185 lekin page 241 khaali). 38k par
  // rukna nahi — offset ko segments mein baanto: har segment 240 pages,
  // agla segment keyword ke naye rukh (men/women/sport…) ya sort rotation
  // se catalog ka baaki hissa explore karta hai. Duplicate client par
  // dedupe hote hain, asal naye products aate rehte hain.
  const SEGMENT_PAGES=240;
  const MODIFIERS=["men","women","kids","sport","casual","summer","winter",
    "fashion","outdoor","travel","home","office","school","party","style",
    "new","classic","modern","daily","gift","premium","comfort","lightweight","colorful",
    "men sport","women fashion","kids school","outdoor travel","home daily",
    "office style","summer casual","winter warm","party gift","premium quality",
    "small","large","mini","portable","electric","wireless","leather","cotton",
    "plastic","metal","wooden","vintage","cute","professional","family","baby"];
  const SORT_ROTATION=["trending","price-asc","price-desc","rating"]
    .filter(x=>x!==sort);
  const MAX_SEGMENT=MODIFIERS.length+SORT_ROTATION.length; // segment 0 asal
  const variantFor=(seg:number):{kw:string;sort:string}=>{
    if(seg<=0) return {kw:keyword,sort};
    if(seg<=MODIFIERS.length){
      const m=MODIFIERS[seg-1];
      return {kw:keyword?`${keyword} ${m}`:m,sort};
    }
    return {kw:keyword,sort:SORT_ROTATION[(seg-MODIFIERS.length-1)%SORT_ROTATION.length]||sort};
  };
  let effPage=page; // asal global page (segment advance par badal sakta hai)
  const fetchAt=async(globalPage:number)=>{
    const seg=Math.floor((globalPage-1)/SEGMENT_PAGES);
    const pageIn=((globalPage-1)%SEGMENT_PAGES)+1;
    const v=variantFor(seg);
    return searchAliExpress(v.kw,pageIn,limit,v.sort,false,opts.categoryId||"",country);
  };
  // Sab parallel: products, settings, categories, pinned — koi kisi ka intezar nahi.
  const wantPinned=!q&&!cat&&!opts.categoryId&&offset===0&&!(opts.minDiscount||0)&&!(opts.maxDiscount||0);
  let [remote,settings,cats,featured]=await Promise.all([
    fetchAt(page),
    getSettings().catch(()=>null),
    getAliCategories(0).catch(()=>null),
    wantPinned?listFeatured().catch(()=>[]):Promise.resolve([]),
  ]);
  // Segment khaali nikla (supplier cap / variant mein kuch nahi) to wahin
  // rukna nahi: aglay segment ke pehle page par khud chale jao.
  for(let tries=0;!remote.products.length&&tries<6&&effPage>SEGMENT_PAGES;tries++){
    const seg=Math.floor((effPage-1)/SEGMENT_PAGES);
    if(seg>=MAX_SEGMENT) break;
    effPage=(seg+1)*SEGMENT_PAGES+1;
    const next=await fetchAt(effPage).catch(()=>null);
    if(next) remote=next;
  }
  const minRating=Math.min(5,Math.max(0,opts.minRating||0));
  const discountOf=(p:Product)=>p.compareAtCents>p.priceCents&&p.compareAtCents>0
    ?Math.round((1-p.priceCents/p.compareAtCents)*100):0;
  const minDisc=Math.max(0,opts.minDiscount||0);
  const maxDisc=Math.max(0,opts.maxDiscount||0);
  // Discount range ke ilawa baaki filters — bands ki asal availability
  // isi set se banti hai, taake chip sirf tab dikhe jab us range ka
  // asal product maujood ho (fake band kabhi nahi).
  // Chhupa filter kabhi nahi: admin automation settings (minRating/maxPrice)
  // sirf homepage feed par lagti hain. User ne search/category khola hai to
  // sirf wahi filter lagega jo us ne khud lagaya aur chip mein dikh raha hai.
  const explicitSearch=!!(q||cat||opts.categoryId);
  const baseFilter=(p:Product)=>
    p.priceCents>0 && p.priceCents<=MAX_SELL_CENTS &&
    (!max||p.priceCents<=max*100) &&
    (!minPriceUsd||p.priceCents>=minPriceUsd*100) &&
    (!minRating||p.rating>=minRating) &&
    (explicitSearch||!settings?.minRating||p.rating>=settings.minRating) &&
    (explicitSearch||!settings?.maxPriceCents||p.priceCents<=settings.maxPriceCents);
  const inRange=(p:Product)=>discountOf(p)>=minDisc&&(!maxDisc||discountOf(p)<=maxDisc);
  // Range filter page ke andar lagta hai: 10-19% walay products discount
  // sort ke pehle pages par nahi hote, is liye matches kam hon to aglay
  // supplier pages scan karo (max 3 extra) warna khaali page aayega.
  let scannedPages=1;
  let pool=remote.products;
  // Page HAR jagah pura bharna hai (feed/search/deals/category sab):
  // guard/filter se matches kam reh jayen to aglay supplier pages scan
  // karo — pehle ye sirf filter par hota tha, plain feed/search mein
  // 20 ki jagah 1-2 products aa kar feed khatam ho jata tha
  // (2026-12-30 live bug). Waves parallel hain taake intezar kam ho;
  // supplier page khaali aaye ya total khatam ho to ruk jao.
  const scanMore=async()=>{
    const MAX_EXTRA=8;
    for(let wave=0;wave<MAX_EXTRA;wave+=4){
      if(pool.filter(p=>baseFilter(p)&&inRange(p)).length>=limit) break;
      const pages=[1,2,3,4].map(i=>effPage+scannedPages-1+i)
        .filter(pg=>Math.floor((pg-1)/SEGMENT_PAGES)<=MAX_SEGMENT);
      if(!pages.length) break;
      const results=await Promise.all(pages.map(pg=>fetchAt(pg).catch(()=>null)));
      let anyProducts=false;
      for(const more of results){
        scannedPages++;
        if(!more||!more.products.length) continue;
        anyProducts=true;
        const seen=new Set(pool.map(p=>p.id));
        pool=[...pool,...more.products.filter(p=>!seen.has(p.id))];
      }
      if(!anyProducts) break;
      // Supplier total khatam: aur scan ka faida nahi.
      if(remote.total!=null&&(effPage+scannedPages-1)*limit>=remote.total
        &&remote.total<=SEGMENT_PAGES*limit) break;
    }
  };
  if(pool.filter(p=>baseFilter(p)&&inRange(p)).length<limit
    &&(remote.products.length>0||(remote.total??0)>0))
    await scanMore();
  // Results bohat kam / khaali: keyword halka karke dobara koshish
  // (spelling pehle hi theek ho chuki, ab words kam / category hatao).
  // User ko searchedFor se saaf pata chalega ke asal mein kya search hua.
  let searchedFor=keyword;
  const matchCount=()=>pool.filter(p=>baseFilter(p)&&inRange(p)).length;
  // AI samajh parallel chali thi: ab tak jawab aa gaya ho to use karo,
  // na aaya ho to intezar bilkul nahi (cache agli dafa kaam aayega).
  const aiInfo=await Promise.race([aiPromise,Promise.resolve(null)]);
  const aiTries=aiInfo?[aiInfo.keyword,...aiInfo.synonyms,
    ...(aiInfo.category?[aiInfo.category]:[])]:[];
  if(normQ&&((remote.total??0)<10||matchCount()===0||
    (understood?.hard&&aiInfo&&aiInfo.keyword!==normQ&&matchCount()<limit))){
    // Synonym fallback bhi: "smartphone" khaali aaye to "mobile phone" /
    // "android phone" khud try — supplier par ho to khaali kabhi nahi.
    const synTries=[...(understood?.suggestions||[]),
      ...(understood?.categoryHint?[understood.categoryHint]:[])];
    const tries=[...aiTries,
      ...searchVariants(normQ).map(v=>[v,catName].filter(Boolean).join(" ")),
      ...synTries, ...(catName?[normQ]:[])];
    for(const variant of [...new Set(tries)].filter(v=>v&&v!==keyword)){
      const alt=await searchAliExpress(variant,((effPage-1)%SEGMENT_PAGES)+1,limit,sort,false,opts.categoryId||"",country)
        .catch(()=>null);
      if(!alt||!alt.products.length) continue;
      const altMatches=alt.products.filter(p=>baseFilter(p)&&inRange(p)).length;
      if(altMatches>matchCount()||((alt.total??0)>(remote.total??0)&&matchCount()===0)){
        remote=alt; pool=alt.products; scannedPages=1; keyword=variant;
        searchedFor=variant;
        if(matchCount()<limit) await scanMore();
        break;
      }
    }
  }
  // Phir bhi khaali: AI keyword se ek koshish (hard query par pehle hi
  // chala tha to dobara nahi). Fail ho to aam jawab hi jayega.
  if(normQ&&matchCount()===0&&!understood?.hard&&(opts.offset||0)===0){
    const ai=await aiKeyword(q).catch(()=>null);
    if(ai&&ai!==keyword){
      const alt=await searchAliExpress(ai,1,limit,sort,false,opts.categoryId||"",country).catch(()=>null);
      if(alt&&alt.products.length){
        remote=alt; pool=alt.products; scannedPages=1; keyword=ai; searchedFor=ai;
        if(matchCount()<limit) await scanMore();
      }
    }
  }
  const bandCounts=new Map<string,number>();
  for(const p of pool.filter(baseFilter)){
    const d=discountOf(p);
    for(const b of DISCOUNT_BANDS)
      if(d>=b.min&&d<=b.max) bandCounts.set(`${b.min}-${b.max}`,(bandCounts.get(`${b.min}-${b.max}`)||0)+1);
  }
  const discountBands=DISCOUNT_BANDS
    .map(b=>({min:b.min,max:b.max,count:bandCounts.get(`${b.min}-${b.max}`)||0}))
    .filter(b=>b.count>0);
  let products=pool.filter(p=>baseFilter(p)&&inRange(p)).slice(0,limit);
  // Homepage feed: admin pinned (featured) products sab se pehle.
  if(wantPinned){
    if(featured.length){
      const price=pricer();
      const pinned:Product[]=featured.filter(f=>f.costCents>0&&!isHaramText(`${f.name} ${f.category}`))
        .map(f=>({ id:f.externalId?`ms-${f.externalId}`:f.id, name:f.name, description:f.name,
          category:/aliexpress/i.test(f.category||"")?"Museshop":f.category,
          ...price(f.costCents,0,{category:f.category}), stock:99, sku:`MS-${f.externalId}`, imageUrl:f.imageUrl,
          rating:f.rating||4.5, soldCount:f.soldCount, source:"aliexpress",
          externalId:f.externalId, active:true }));
      const pinnedIds=new Set(pinned.map(p=>p.id));
      products=[...pinned,...products.filter(p=>!pinnedIds.has(p.id))].slice(0,limit);
    }
  }
  if(sort==="price-asc")products=[...products].sort((a,b)=>a.priceCents-b.priceCents);
  if(sort==="deals"||sort==="discount")products=[...products].sort((a,b)=>discountOf(b)-discountOf(a)||a.priceCents-b.priceCents);
  if(sort==="price-desc")products=[...products].sort((a,b)=>b.priceCents-a.priceCents);
  if(sort==="rating")products=[...products].sort((a,b)=>b.rating-a.rating);
  if(sort==="trending")products=[...products].sort((a,b)=>(b.soldCount||0)-(a.soldCount||0));
  if(sort==="new")products=[...products].sort((a,b)=>
    (b.externalId||"").length-(a.externalId||"").length ||
    (b.externalId||"").localeCompare(a.externalId||""));
  // AI algorithm ranking: featured pehle page ke top products query se
  // asal milan par tartib. 1.2s hadd — jawab na aaye to aam tartib,
  // cache agli dafa wahi page foran rank karega. User ki chuni sort
  // (price/rating waghera) kabhi nahi badalti.
  if(sort==="featured"&&offset===0&&products.length>=4){
    const pinnedCount=wantPinned?products.filter(p=>featured.some((f:any)=>
      (f.externalId?`ms-${f.externalId}`:f.id)===p.id)).length:0;
    const head=products.slice(0,pinnedCount), tail=products.slice(pinnedCount);
    if(tail.length>=4){
      const ranked=await Promise.race([
        aiRerank(q||catName||"popular products shoppers love",tail).catch(()=>null),
        new Promise<null>(r=>setTimeout(()=>r(null),1200))]);
      if(ranked?.length){
        const byId=new Map(tail.map(p=>[p.id,p]));
        const ordered=ranked.map(id=>byId.get(id)).filter(Boolean) as Product[];
        if(ordered.length===tail.length) products=[...head,...ordered];
      } else if(!q){
        // AI jawab na aaye aur ye general feed ho: naya user popular +
        // quality + diversity par — ek hi type pehla page na bhare.
        // Explicit search par supplier relevance hi rehti hai.
        products=[...head,...diversify(tail,p=>qualityScore(p),{keepTop:3,penalty:5})];
      }
    }
  }
  const total=remote.total??products.length;
  const topCats=cats?.categories.filter(c=>c.parentId==="0"||c.parentId==="").slice(0,20).map(c=>c.name);
  const consumed=(effPage+scannedPages-1)*limit;
  const segNow=Math.floor((effPage-1)/SEGMENT_PAGES);
  return { products, total, searchedFor, originalQuery:q, localTotal:0, remoteTotal:remote.total??0, limit, offset, page:effPage,
    nextOffset:consumed, discountBands,
    // Related searches + query se samjhi qeemat hadd (chip dikhane ke liye).
    suggestions:[...new Set([...(aiInfo?.synonyms||[]),...(understood?.suggestions||[])])].slice(0,6),
    appliedMaxPrice:max||0, appliedMinPrice:minPriceUsd||0,
    // Load tab tak chale jab tak asal products/segments baaki hain —
    // supplier total (38k) par rukna nahi, catalog explore hota rahe.
    // Khaali/kam page par hasMore band NAHI hota: pehle products.length
    // ki shart se ek khaali page poora feed khatam kar deta tha
    // ("You have seen everything" total 24k ke bawajood). Khatam sirf
    // tab jab supplier total asal mein poora ho jaye.
    hasMore:segNow<=MAX_SEGMENT&&(
      !explicitSearch?segNow<MAX_SEGMENT
      :remote.total==null?pool.length>0||consumed<=limit
      :consumed<remote.total||
        // Supplier cap (240 pages) se bara total ho to segments se
        // baaki catalog bhi load ho, total jitna scroll chale.
        (remote.total>SEGMENT_PAGES*limit&&segNow<MAX_SEGMENT)),
    categories:topCats?.length?topCats:ALI_CATEGORIES, allCategories:cats?.total||0,
    categoriesDeep:!!cats?.deep, categoriesSyncing:!!cats?.syncing,
    // Live catalog access hai, stored products 0 — 111M storage sync nahi.
    catalogMode:"live", storedProducts:0,
    catalogTotal:total, sellable:total, unpriced:0,
    profitPercent:currentPricing.marginMidPercent, syncedAt:lastSyncedAt, autoSync:AUTO_SYNC, fromCache:false,
    sources:[remote.status] as SourceStatus[] };
}

// --- Product detail (ds.product.get) ---
// ROOT CAUSE (2026-12-29 live HTTP 500): AliExpress TOP gateway list DTOs ko
// array nahi, wrapper object mein deta hai —
// ae_item_sku_info_dtos: { ae_item_sku_info_d_t_o: [...] }.
// Purana code us par .map() chalata tha, TypeError, API 500, page par
// "Product not found" har product par. Ab har shape handle hota hai aur
// detail fail ho to listed-product fallback hai (neeche getLiveProduct).
export function parseProductId(id:string){
  const raw=String(id||"").trim();
  const m=raw.match(/^(?:ms|aliexpress)-(\d{6,})$/i)||raw.match(/^(\d{6,})$/);
  return m?m[1]:"";
}
function asArray(v:any):any[]{
  if(Array.isArray(v)) return v;
  if(v&&typeof v==="object"){
    for(const k of ["ae_item_sku_info_d_t_o","ae_item_sku_info_dto","ae_sku_property_d_t_o",
      "ae_sku_property_dto","sku","skus","item","items","list","data","result","string","image_url","image_urls"])
      if(Array.isArray(v[k])) return v[k];
    for(const val of Object.values(v)) if(Array.isArray(val)&&val.length) return val;
    return [v];
  }
  return [];
}
function imageList(v:any):string[]{
  if(!v) return [];
  if(Array.isArray(v)) return v.flatMap(imageList);
  if(typeof v==="object") return imageList(v.image_urls??v.imageUrls??v.images??v.string??v.image_url??v.url??"");
  return String(v).split(/[;,]/).map(x=>x.trim()).filter(x=>/^https?:\/\//.test(x));
}
function findDetailResult(root:any):any{
  const isDetail=(v:any)=>v&&typeof v==="object"&&
    (v.ae_item_base_info_dto||v.ae_item_sku_info_dtos||v.ae_item_sku_info_dto||v.subject);
  const paths=[root?.data?.aliexpress_ds_product_get_response?.result,
    root?.data?.aliexpress_ds_product_get_response?.resp_result?.result,
    root?.aliexpress_ds_product_get_response?.result,
    root?.aliexpress_ds_product_get_response?.resp_result?.result,
    root?.data?.resp_result?.result,root?.resp_result?.result,
    root?.data?.result,root?.result,root?.data,root];
  for(const cand of paths) if(isDetail(cand)) return cand;
  // BFS fallback (list mapping jaisa): kahin bhi detail-jaisa object.
  const seen=new Set<any>(); const queue:[any,number][]=[[root,0]];
  while(queue.length){
    const [v,d]=queue.shift()!;
    if(!v||typeof v!=="object"||seen.has(v)||d>6) continue;
    seen.add(v);
    if(isDetail(v)) return v;
    (Array.isArray(v)?v:Object.values(v)).forEach(x=>queue.push([x,d+1]));
  }
  return null;
}

// Variant rate ka pakka tareeqa (Boss 2026-12-30, hoodie video):
// variant sell rate currency conversion par NAHI, main rate ke ratio
// par banta hai. Sab se sasti SKU = main rate, baaki variant =
// main rate x (SKU raw / sab se sasti SKU raw), ratio 0.5x-2x hadd
// mein. Raw values ek hi currency/scale mein hoti hain, is liye
// currency gadbad (PKR amount USD label ke sath) ratio ko bigaad hi
// nahi sakti — variant hamesha main ke aas paas, asal farq bhi dikhta
// hai. Pichla anchor guard is liye fail hua: main rate feed/listed
// price se override ho jata tha lekin variants purani converted
// qeemat par rehte thay, aur anchor (base/min converted) khud bhi
// usi ghalat scale par tha to 3x wali shart kabhi lagi hi nahi.
export function variantRatio(raw:number,minRaw:number):number{
  if(!(raw>0)||!(minRaw>0)) return 1;
  return Math.min(2,Math.max(0.5,raw/minRaw));
}
export function variantPriceCents(mainPriceCents:number,raw:number,minRaw:number):number{
  if(!(mainPriceCents>0)) return 0;
  return Math.max(1,Math.round(mainPriceCents*variantRatio(raw,minRaw)));
}
// Main rate badle (feed/listed override ya fallback merge) to variants
// bhi usi ratio se rescale — sab se sasta variant hi purana main rate
// hai (ratio 1), is liye wahi base hai.
function rescaleVariants(product:Product,mainPriceCents:number,mainCostCents:number):Product{
  const vs=product.variants||[];
  if(!vs.length||!(mainPriceCents>0)) return product;
  const oldMain=Math.min(...vs.map(v=>v.priceCents).filter(c=>c>0));
  if(!(oldMain>0)||oldMain===mainPriceCents) return product;
  const oldCost=vs.find(v=>v.priceCents===oldMain)?.costCents||0;
  return {...product,variants:vs.map(v=>{
    const priceCents=variantPriceCents(mainPriceCents,v.priceCents,oldMain);
    const costCents=oldCost>0&&mainCostCents>0
      ?Math.max(1,Math.round(mainCostCents*variantRatio(v.costCents,oldCost)))
      :v.costCents;
    const feeCents=v.priceCents>0?Math.round(priceCents*(v.feeCents||0)/v.priceCents):v.feeCents;
    return {...v,priceCents,costCents,feeCents,
      profitCents:priceCents-costCents-(v.freightCents||0)-(feeCents||0)};
  })};
}
export function mapDsProductDetail(root:any,pid:string,ctx?:LocaleCtx):Product|null{
  const res=findDetailResult(root);
  if(!res) return null;
  const base=res.ae_item_base_info_dto||res.base_info_dto||res.base_info||res;
  const title=String(pick(base,["subject","title","product_title","name"])||"").trim();
  if(!title) return null;
  const skuRaw=res.ae_item_sku_info_dtos??res.ae_item_sku_info_dto??res.sku_info_dtos
    ??base.ae_item_sku_info_dtos;
  // SKU rows mein aksar currency field hi nahi hota — supplier PKR amount
  // bhejta hai aur wo USD samajh kar dobara rate se multiply ho jata tha
  // (jacket main Rs 2,626, variant Rs 12,863/17,151, 2026-12-30 video).
  // Currency pehle SKU row se, na mile to base/result ki currency se.
  const baseCur=rowCurrencyOf(base)??rowCurrencyOf(res);
  const baseCentsRaw=toUsdCents(moneyCents(pick(base,["sale_price","price","min_price","offer_sale_price"])),baseCur,ctx);
  const skuRows=asArray(skuRaw);
  const rawOf=(x:any)=>moneyCents(pick(x,["offer_sale_price","offerSalePrice","sale_price","salePrice",
    "sku_price","skuPrice","price","app_sale_price"]));
  const curOf=(x:any)=>rowCurrencyOf(x)??baseCur;
  // Anchor: base/min qeemat. Variant is se 3 guna se zyada ho aur local
  // rate se divide karne par anchor ke aas paas aa jaye to wo asal mein
  // local (PKR) amount tha jo bina label aaya — divide karke theek karo.
  const converted=skuRows.map((x:any)=>toUsdCents(rawOf(x),curOf(x),ctx)).filter((c:number)=>c>0);
  const anchor=baseCentsRaw>0?baseCentsRaw:(converted.length?Math.min(...converted):0);
  const normalizeSku=(rawCents:number,cur:any):number=>{
    const cents=toUsdCents(rawCents,cur,ctx);
    if(ctx?.rate&&ctx.rate>10&&anchor>0&&cents>anchor*3){
      const divided=Math.round(rawCents/ctx.rate);
      if(divided>=anchor*0.25&&divided<=anchor*3.5) return divided;
    }
    return cents;
  };
  const skus=skuRows
    .map((x:any)=>{
      const skuCur=curOf(x);
      const cents=normalizeSku(rawOf(x),skuCur);
      const original=normalizeSku(moneyCents(pick(x,["sku_price","skuPrice","original_price","retail_price"])),skuCur);
      const propRows=asArray(x.ae_sku_property_dtos??x.sku_property_list??x.ae_sku_property_dto);
      const props=propRows
        .map((pr:any)=>String(pick(pr,["property_value_definition_name","sku_property_value",
          "property_value_name","value"])||"").trim()).filter(Boolean);
      const propImg=propRows.map((pr:any)=>String(pick(pr,
        ["sku_property_image_path","property_image_path","image_path","image_url"])||""))
        .find((u:string)=>/^https?:\/\//.test(u));
      const attr=String(pick(x,["sku_attr","skuAttr"])||"");
      const rawSale=rawOf(x);
      const rawOriginal=moneyCents(pick(x,["sku_price","skuPrice","original_price","retail_price"]));
      return { raw:x, _cents:cents, _original:original>cents?original:0,
        _raw:rawSale, _rawOriginal:rawOriginal>rawSale?rawOriginal:0,
        _stock:Number(pick(x,["sku_available_stock","s_k_u_available_stock","stock","inventory"])||0)||0,
        _label:(props.join(" · ")||attr.replace(/\d+:\d+#?/g,"").replace(/[;|]/g," · ").trim()).slice(0,80)||"Standard",
        _attr:attr.slice(0,200), _img:propImg };
    })
    .filter((x:any)=>x._raw>0||x._cents>0)
    .sort((a:any,b:any)=>(a._raw||a._cents)-(b._raw||b._cents));
  const best=skus.find((x:any)=>x._stock>0)||skus[0];
  const baseCents=baseCentsRaw;
  // Main qeemat sab se sasti SKU se (list/feed ki min qeemat jaisi) —
  // best in-stock SKU mehnga ho to detail feed se alag na ho. Order ke
  // liye skuId phir bhi best in-stock wala rehta hai.
  const costCents=skus[0]?skus[0]._cents:baseCents;
  const images=[...new Set([...imageList(res.ae_multimedia_info_dto),...imageList(base.image_urls),
    ...imageList(base.image_url),...imageList(res.image_urls)])];
  // mobile_detail aksar moduleList JSON hota hai; parser sirf text modules
  // nikaalta hai. Khaali/garbage JSON par product naam hi description hai,
  // raw JSON customer ko kabhi nahi jayega.
  const desc=[base.mobile_detail,base.detail,base.description,
      res.mobile_detail,res.detail,res.description]
    .map(raw=>cleanProductDescription(raw)).find(Boolean)||title;
  const sold=Number(String(pick(base,["sales_count","sold_count","orders","trade_count"])??"").replace(/[^0-9]/g,""));
  const logistics=res.logistics_info_dto||res.ae_logistics_info_dto||{};
  const specs=extractSpecs(res,base);
  const brandSpec=specs.find(x=>/brand/i.test(x.name))?.value;
  const videoRaw=String(pick(res.ae_multimedia_info_dto||{},
    ["video_url","videoUrl"])||pick(base,["video_url","product_video_url"])||"");
  const detailFreight=rowFreightCents(logistics,rowCurrencyOf(logistics),ctx)
    ??rowFreightCents(base,rowCurrencyOf(base),ctx);
  const product:Product={...aliRow({itemId:pick(base,["product_id","productId","item_id"])||pid,
      title,targetSalePrice:costCents/100,
      targetOriginalPrice:skus[0]?skus[0]._original/100:0,

      itemMainPic:images[0]||"",
      score:pick(base,["avg_evaluation_rating","evaluation_rate","rating","score"]),
      categoryName:pick(base,["category_name","first_level_category_name","categoryName"])},
      "Museshop",ctx,detailFreight),
    description:desc||title, images,
    ...(specs.length?{specs}:{}),
    ...(brandSpec&&!/aliexpress/i.test(brandSpec)&&!/^(none|no brand|unbranded|other)$/i.test(brandSpec.trim())?{brand:brandSpec.slice(0,60)}:{}),
    ...(/^https?:\/\/[^\s]+\.(mp4|webm)/i.test(videoRaw)?{videoUrl:videoRaw}:{}),
    stock:skus.length?skus.reduce((s:number,x:any)=>s+x._stock,0):99,
    ...(sold>0?{soldCount:sold}:{}),
    ...(logistics.delivery_time||logistics.estimated_delivery_time
      ?{deliveryDays:String(logistics.delivery_time||logistics.estimated_delivery_time)}:{}),
    ...(best?.raw?.sku_id||best?.raw?.skuId?{skuId:String(best.raw.sku_id??best.raw.skuId)}:{}),
    ...(best?{skuAttr:best._attr}:{}),
    variants:[]};
  // Variant rates ratio se: sab se sasti SKU = main rate (product.
  // priceCents), baaki main x raw-ratio (0.5x-2x hadd). Cost bhi usi
  // ratio se taake cart/checkout/admin snapshot ek hi kahani kahe.
  const minRaw=skus.length?(skus[0]._raw||skus[0]._cents):0;
  product.variants=skus.slice(0,24).map((x:any)=>{
    const ratio=variantRatio(x._raw||x._cents,minRaw);
    const priceCents=variantPriceCents(product.priceCents,x._raw||x._cents,minRaw);
    const vCost=Math.max(1,Math.round(costCents*ratio));
    const vOriginal=x._rawOriginal>0&&x._raw>0
      ?Math.round(vCost*Math.min(3,x._rawOriginal/x._raw)):0;
    const b=pricer()(vCost,vOriginal> vCost?vOriginal:0,
      {category:String(pick(base,["category_name","first_level_category_name","categoryName"])||""),
       freightCents:detailFreight});
    const feeCents=b.priceCents>0?Math.round(priceCents*b.feeCents/b.priceCents):b.feeCents;
    return { skuId:x.raw.sku_id||x.raw.skuId?String(x.raw.sku_id??x.raw.skuId):undefined,
      skuAttr:x._attr,label:x._label,priceCents,
      freightCents:b.freightCents,freightEstimated:b.freightEstimated,
      feeCents,profitCents:priceCents-vCost-b.freightCents-feeCents,
      marginPercent:b.marginPercent,
      originalCostCents:vOriginal>vCost?vOriginal:0,
      costCents:vCost,stock:x._stock,
      ...(x._img?{imageUrl:x._img}:{}) };
  });
  if(product.stock<=0&&best) product.stock=best._stock||99;
  return product;
}

// Specifications asal properties se: ae_item_properties / property list
// har shape mein; naam-value jode, haram/duplicate saaf, max 30.
export function extractSpecs(res:any,base:any):{name:string;value:string}[]{
  const out:{name:string;value:string}[]=[]; const seen=new Set<string>();
  const add=(name:any,value:any)=>{
    const n=String(name||"").replace(/<[^>]+>/g," ").trim().slice(0,60);
    const v=String(value||"").replace(/<[^>]+>/g," ").trim().slice(0,160);
    if(!n||!v||seen.has(n.toLowerCase())||isHaramText(`${n} ${v}`)) return;
    if(/aliexpress|seller|store id|shop/i.test(n)) return;
    seen.add(n.toLowerCase()); out.push({name:n,value:v});
  };
  const rows=[res?.ae_item_properties,res?.item_properties,res?.properties,
    res?.ae_product_properties,base?.ae_item_properties,base?.properties,
    res?.product_properties_dto,res?.ae_item_property_dtos];
  for(const raw of rows) for(const r of asArray(raw)){
    if(!r||typeof r!=="object") continue;
    add(pick(r,["attr_name","attrName","property_name","name","key","title"]),
        pick(r,["attr_value","attrValue","property_value","value","content"]));
  }
  const pkg=res?.package_info_dto||res?.ae_package_info_dto||{};
  if(pkg.package_weight) add("Package weight",`${pkg.package_weight} kg`);
  const dims=[pkg.package_length,pkg.package_width,pkg.package_height].filter(Boolean);
  if(dims.length===3) add("Package size",`${dims.join(" × ")} cm`);
  return out.slice(0,30);
}

export async function getLiveProduct(id:string,country="PK"){
  const ctx=await localeCtx(country);
  await refreshMarkup();
  const pid=parseProductId(id);
  if(!pid) return { product:null, related:[] as Product[], moreToLove:[] as Product[] };
  let product:Product|null=null;
  // 1) Fresh detail API (price server-verify yahin se hoti hai).
  try{
    const r=await aliCall("aliexpress.ds.product.get",
      {product_id:pid,ship_to_country:ctx.country,target_currency:ctx.currency,target_language:"en"},1,8000);
    if(r&&!r.data?.error_response){
      const found=mapDsProductDetail(r.data,pid,ctx);
      if(found&&found.priceCents>0&&found.priceCents<=MAX_SELL_CENTS&&!isHaramText(`${found.name} ${found.category}`))
        product=found;
      else if(found&&!isHaramText(`${found.name} ${found.category}`))
        product=found; // price 0 ho to fallback se price merge hoga
    }
  }catch{ /* detail fail — fallback chain neeche hai, crash kabhi nahi */ }
  // 2) Fallback: listed product kabhi "not found" na ho.
  if(!product||product.priceCents<=0){
    const refreshPrice=(p:Product):Product=>{
      if(p.costCents<=0) return p;
      const b=pricer()(p.costCents,p.originalCostCents||0,
        {category:p.category,
         freightCents:p.freightEstimated?null:(p.freightCents??null)});
      return {...p,...b};
    };
    let fallback:Product|null=null;
    const indexed=productIndex.get(pid);
    if(indexed&&Date.now()-indexed.at<PRODUCT_INDEX_TTL) fallback=indexed.product;
    if(!fallback) for(const {data} of pageCache.values()){
      fallback=data.products.find(p=>p.externalId===pid&&p.priceCents>0)||null;
      if(fallback) break;
    }
    if(!fallback){
      const featured=await listFeatured().catch(()=>[]);
      const f=featured.find((x:any)=>String(x.externalId)===pid&&x.costCents>0);
      if(f) fallback={ id:`ms-${pid}`, name:f.name, description:f.name,
        category:/aliexpress/i.test(f.category||"")?"Museshop":f.category,
        ...pricer()(f.costCents,0,{category:f.category}), stock:99, sku:`MS-${pid}`, imageUrl:f.imageUrl,
        rating:f.rating||4.5, soldCount:f.soldCount, source:"aliexpress",
        externalId:pid, active:true };
    }
    if(!fallback){
      // Aakhri rasta: id ko keyword bana kar live search, sirf exact match.
      const searched=await searchAliExpress(pid,1,20,"",false,"",ctx.country).catch(()=>null);
      fallback=searched?.products.find(p=>p.externalId===pid&&p.priceCents>0)||null;
    }
    if(fallback&&!isHaramText(`${fallback.name} ${fallback.category}`)){
      fallback=refreshPrice(fallback);
      product=product&&product.priceCents<=0
        ?rescaleVariants({...fallback,description:product.description||fallback.description,
           images:product.images?.length?product.images:fallback.images,
           variants:product.variants?.length?product.variants:fallback.variants,
           skuId:product.skuId||fallback.skuId,skuAttr:product.skuAttr||fallback.skuAttr,
           deliveryDays:product.deliveryDays||fallback.deliveryDays},
           fallback.priceCents,fallback.costCents)
        :fallback;
    }else if(product&&product.priceCents<=0) product=null;
  }
  // Asal freight real-time: pehle D1 cache (product+mulk), na ho to
  // supplier freight query. Fee qeemat mein add hoti hai (customer ko
  // checkout par delivery charge nahi), free tag sirf asal 0 par.
  // Query fail/shape alag ho to estimate rehta hai, tag nahi lagta.
  if(product&&product.externalId){
    try{
      let rec=await getFreight(product.externalId,ctx.country).catch(()=>null);
      if(!rec){
        const { freightQuote }=await import("./ds");
        const q=await Promise.race([
          freightQuote(product.externalId,1,ctx.country,product.skuId),
          new Promise<null>(r=>setTimeout(()=>r(null),6000))]);
        const opts=(q?.options||[]).filter(o=>o.freightCents!=null)
          .sort((a,b)=>(a.freightCents??0)-(b.freightCents??0));
        if(opts.length){
          const best=opts[0];
          rec={productId:product.externalId,country:ctx.country,
            freightCents:best.freightCents!,service:best.service,
            minDays:best.minDays,maxDays:best.maxDays,
            source:"freight-query",checkedAt:Date.now()};
          await saveFreight(rec).catch(()=>{});
        } else if(q?.options?.length&&!product.deliveryDays){
          const o=q.options[0];
          if(o.minDays||o.maxDays)
            product={...product,deliveryDays:`${o.minDays??o.maxDays}-${o.maxDays??o.minDays}`};
        }
      }
      if(rec){
        // Asal freight se sirf free tag + delivery din; qeemat feed wali
        // hi rehti hai (ek hi pricing source, Boss 2026-12-30).
        product={...product,freeDelivery:rec.freightCents===0,
          ...(rec.minDays||rec.maxDays
            ?{deliveryDays:`${rec.minDays??rec.maxDays}-${rec.maxDays??rec.minDays}`}:{})};
      }
    }catch{ /* freight na mile to estimate, tag nahi */ }
  }
  // Feed mein jo qeemat dikhi, detail par bilkul wahi: listed product
  // index/cache mein ho to main price/cost/compare wahi se (detail SKU
  // cost list cost se alag ho sakta hai — customer ko farq kabhi nahi).
  if(product&&product.externalId){
    let listed:Product|null=null;
    const idx=productIndex.get(product.externalId);
    if(idx&&Date.now()-idx.at<PRODUCT_INDEX_TTL) listed=idx.product;
    if(!listed) for(const {data} of pageCache.values()){
      listed=data.products.find(p=>p.externalId===product!.externalId&&p.priceCents>0)||null;
      if(listed) break;
    }
    // Cache/index mein na ho (doosra isolate, direct link, checkout
    // verify) to id search se listed rate la kar variants rescale karo
    // — warna checkout par variant purani ghalat scale par chala jata.
    if(!listed){
      const searched=await searchAliExpress(product.externalId,1,20,"",false,"",ctx.country).catch(()=>null);
      listed=searched?.products.find(p=>p.externalId===product!.externalId&&p.priceCents>0)||null;
    }
    if(listed&&listed.priceCents>0&&listed.id!==undefined)
      // Main rate feed wala, variants bhi usi ratio se rescale —
      // yahi woh jagah thi jahan main Rs 3,041 aur variant
      // Rs 19,088-20,333 reh jata tha (2026-12-30 hoodie video).
      product=rescaleVariants({...product,costCents:listed.costCents,
        priceCents:listed.priceCents,compareAtCents:listed.compareAtCents,
        originalCostCents:listed.originalCostCents},
        listed.priceCents,listed.costCents);
  }
  if(product) indexProducts([product]);
  let related:Product[]=[]; let moreToLove:Product[]=[];
  if(product){
    const [rel,cat]=await Promise.all([
      searchAliExpress(product.name.split(/\s+/).slice(0,3).join(" "),1,50,"",false,"",ctx.country).catch(()=>null),
      product.category&&product.category!=="Museshop"
        ?searchAliExpress(product.category,1,50,"trending",false,"",ctx.country).catch(()=>null)
        :Promise.resolve(null),
    ]);
    related=(rel?.products||[]).filter(p=>p.id!==product!.id).slice(0,12);
    const seen=new Set([product.id,...related.map(p=>p.id)]);
    moreToLove=(cat?.products||[]).filter(p=>!seen.has(p.id)).slice(0,12);
    if(moreToLove.length<4)
      moreToLove=[...moreToLove,...(rel?.products||[])
        .filter(p=>!seen.has(p.id)&&!moreToLove.some(m=>m.id===p.id))].slice(0,12);
  }
  return { product, related, moreToLove };
}

export function catalogStats(c:LiveCatalog){
  const total=c.remoteTotal??c.products.length;
  return { total, sellable:total, priced:total, unpriced:0,
    categories:ALI_CATEGORIES, allCategories:0, lowStock:0 };
}

// Photo matches sirf chand hote hain (supplier image search cap) —
// un ke titles se asal product keyword nikaalo taake text search se
// milte julte products infinite scroll mein judte jayein. Rang/size/
// marketing words keyword tang kar dete hain, wo hata diye jate hain.
const IMAGE_STOP=new Set(["the","and","for","with","new","hot","sale","free","shipping",
  "high","quality","best","cheap","buy","online","price","fashion","style","stylish",
  "2024","2025","2026","2027","pcs","pc","set","pack","lot","size","color","colour",
  "black","white","red","blue","green","pink","yellow","purple","orange","grey","gray",
  "brown","beige","gold","silver","men","mens","women","womens","man","woman","male","female",
  "small","large","mini","big","plus","pro","max","ultra","super","premium","luxury",
  "original","brand","design","designer","trendy","popular","arrival","arrivals","dropshipping"]);
export function imageSearchKeyword(products:Product[]):string{
  const titles=products.slice(0,12).map(p=>normalizeSearchQuery(p.name||"")).filter(Boolean);
  if(!titles.length) return "";
  const freq=new Map<string,number>(); const pos=new Map<string,number>();
  for(const t of titles){
    const words=[...new Set(t.split(" ").filter(w=>
      w.length>=3&&!/^\d+$/.test(w)&&!IMAGE_STOP.has(w)))];
    words.forEach((w,i)=>{ freq.set(w,(freq.get(w)||0)+1);
      pos.set(w,(pos.get(w)||0)+i); });
  }
  const ranked=[...freq.entries()]
    .sort((a,b)=>b[1]-a[1]||(pos.get(a[0])! /a[1])-(pos.get(b[0])! /b[1]));
  // Jo word kai matches mein aaya wahi asal product hai; aise 4 tak lo.
  const common=ranked.filter(([,n])=>n>=2).slice(0,4).map(([w])=>w);
  if(common.length>=2) return common.join(" ");
  // Matches bohat mukhtalif hon to pehle (sab se qareebi) match ke
  // pehle maani walay words hi keyword hain.
  const first=titles[0].split(" ").filter(w=>
    w.length>=3&&!/^\d+$/.test(w)&&!IMAGE_STOP.has(w)).slice(0,4);
  return (first.length?first:ranked.slice(0,3).map(([w])=>w)).join(" ");
}

// --- Image search (aliexpress.ds.image.search) ---
// Docs: image_file_bytes file part, max 100 KB, product_cnt max 150,
// shpt_to/target_currency/target_language/sort optional. Photo server par
// save NAHI hoti — sirf supplier ko bhej kar results wapas. File param
// TOP signature mein shamil nahi hota.
export async function searchByImage(bytes:Uint8Array,filename:string,mime:string,country="PK"){
  const ctx=await localeCtx(country);
  await refreshMarkup();
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret) return {products:[] as Product[],error:"Image search is not available yet"};
  const params:Record<string,string>={method:"aliexpress.ds.image.search",app_key:k.appKey,
    timestamp:new Date().toISOString().slice(0,19).replace("T"," "),format:"json",v:"2.0",
    sign_method:"md5",...(k.accessToken?{session:k.accessToken}:{}),
    target_language:"EN",target_currency:ctx.currency,product_cnt:"48",shpt_to:ctx.country,
    sort:"LAST_VOLUME_DESC"};
  params.sign=aliSign(params,k.appSecret);
  const form=new FormData();
  for(const [key,v] of Object.entries(params)) form.append(key,v);
  form.append("image_file_bytes",new Blob([bytes as any],{type:mime}),filename);
  let data:any=null;
  try{
    const r=await fetch("https://api-sg.aliexpress.com/sync",
      {method:"POST",body:form,signal:AbortSignal.timeout(30_000)});
    data=await r.json().catch(()=>null);
  }catch{ return {products:[] as Product[],error:"Image search failed. Please try again."}; }
  const err=data?.error_response;
  if(err) return {products:[] as Product[],
    error:"Image search is not available for this photo. Try a clearer product photo."};
  const wrap=data?.aliexpress_ds_image_search_response||data;
  const result=wrap?.data||wrap?.result||wrap;
  if(wrap?.rsp_msg&&/error|fail/i.test(String(wrap.rsp_msg))&&!result?.products)
    return {products:[] as Product[],error:"No matches found for this photo."};
  const list=extractProductList(result);
  const seen=new Set<string>();
  const products=list.map((p:any)=>aliRow(p,"Museshop",ctx)).filter(p=>{
    if(p.priceCents<=0||!p.externalId||seen.has(p.id)) return false;
    if(isHaramText(`${p.name} ${p.category}`)) return false;
    seen.add(p.id); return true;
  }).slice(0,48);
  indexProducts(products);
  return {products};
}
