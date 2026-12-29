import crypto from "crypto";
import { readKeys, type Product } from "./db";
import { getSettings, listFeatured } from "./settings";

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
const PAGE_TTL = AUTO_SYNC.productPageSeconds*1000, PAGE_CACHE_MAX = 120;
// Stale-while-revalidate: fresh 60s, phir 10 min tak purana cache foran
// do aur background mein refresh karo; supplier error/429 par bhi purana
// cache hi chalega taake store kabhi khaali na dikhe.
const PAGE_STALE_MS = 10*60*1000;
const inflight = new Map<string,Promise<RemotePage>>();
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

let currentMarkup=25; // admin settings se refresh hota hai (default Boss ka 25%)
async function refreshMarkup(){ try{ currentMarkup=(await getSettings()).markupPercent; }catch{} return currentMarkup; }
function pricer(){
  const markup=currentMarkup;
  return (costCents:number)=>{ const priceCents=costCents>0?Math.round(costCents*(1+markup/100)):0;
    return { costCents, priceCents, compareAtCents:priceCents>0?Math.round(priceCents*1.25):0 }; };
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
function aliRow(raw:any, category="AliExpress"):Product{
  const price=pricer();
  // Row kabhi {item:{...}} / {product:{...}} mein lapeta aata hai.
  const p=(raw&&(raw.item||raw.product||raw.data)&&typeof (raw.item||raw.product||raw.data)==="object"
    &&pick(raw.item||raw.product||raw.data,["title","product_title","subject","itemId","item_id","product_id"]))
    ?(raw.item||raw.product||raw.data):(raw||{});
  const id=String(pick(p,["itemId","item_id","productId","product_id","id","itemid","productIdStr","item_id_str"])??"")
    .replace(/[^0-9]/g,"");
  const title=String(pick(p,["title","product_title","productTitle","itemTitle","subject","name"])||"AliExpress product");
  const costCents=moneyCents(pick(p,["targetSalePrice","target_sale_price","salePrice","sale_price",
    "offerSalePrice","offer_sale_price","appSalePrice","app_sale_price","discountPrice","discount_price",
    "price","minPrice","min_price","skuPrice","sku_price","formattedPrice","formatted_price",
    "targetOriginalPrice","target_original_price","originalPrice","original_price","maxPrice","max_price"])
    ??pick(p.priceInfo||p.prices||p.skuInfo||{},["salePrice","price","minPrice","formattedPrice"]));
  const imgRaw=pick(p,["itemMainPic","item_main_pic","product_main_image_url","imageUrl","image_url",
    "mainImage","main_image","picUrl","pic_url","thumbnail","image","itemImage","productImage"]);
  const imgList=pick(p,["images","imageUrls","image_urls","imageList"]);
  const imageUrl=String(imgRaw||(Array.isArray(imgList)?imgList[0]:String(imgList||"").split(/[;,]/)[0])||"");
  let rating=parseFloat(String(pick(p,["score","evaluate_rate","evaluationRate","evaluation_rate",
    "rating","avg_evaluation_rating","starRating","star_rating"])??"").replace(/[^0-9.]/g,""));
  if(!Number.isFinite(rating)||rating<=0) rating=4.5;
  if(rating>5) rating=Math.min(5,rating/20); // evaluate_rate percent (95.5%) -> 5-star scale
  const sold=Number(String(pick(p,["orders","soldCount","sales_count","tradeCount","volume"])??"").replace(/[^0-9]/g,""));
  return { id:`aliexpress-${id}`, name:title,
    description:title,
    category:String(pick(p,["itemTopCategoryName","topCategoryName","categoryName","category_name",
      "firstLevelCategoryName","category"])||category),
    ...price(costCents), stock:99, sku:`ALI-${id}`,
    imageUrl, rating:Math.round(rating*10)/10,
    ...(sold>0?{soldCount:sold}:{}),
    source:"aliexpress", externalId:id, active:true };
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
export async function aliCall(method:string, extra:Record<string,string>){
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret) return null;
  const params:Record<string,string>={method,app_key:k.appKey,
    timestamp:new Date().toISOString().slice(0,19).replace("T"," "),format:"json",v:"2.0",sign_method:"md5",
    ...(k.accessToken?{session:k.accessToken}:{}),...extra};
  params.sign=aliSign(params,k.appSecret);
  return getJSON("https://api-sg.aliexpress.com/sync?"+new URLSearchParams(params));
}

export async function searchAliExpress(q:string,page:number,size:number,sort="",fallback=false,categoryId=""):Promise<RemotePage>{
  const key=`ali|${q}|${page}|${size}|${sort}|${fallback}|${categoryId}`;
  const hit=pageCache.get(key);
  const age=hit?Date.now()-hit.at:Infinity;
  if(hit && age<PAGE_TTL) return hit.data;
  if(hit && age<PAGE_STALE_MS){
    // Purana do, peeche refresh (dedupe ke sath) — user ko intezar nahi.
    if(!inflight.has(key)){
      const job=fetchAliExpressPage(q,page,size,sort,fallback,categoryId)
        .catch(()=>hit.data).finally(()=>inflight.delete(key));
      inflight.set(key,job);
    }
    return hit.data;
  }
  // Cache nahi ya bohat purana: dedupe karke fresh lao; fail ho to purana.
  if(!inflight.has(key)){
    const job=fetchAliExpressPage(q,page,size,sort,fallback,categoryId)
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

async function fetchAliExpressPage(q:string,page:number,size:number,sort="",fallback=false,categoryId=""):Promise<RemotePage>{
  await refreshMarkup();
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret){
    lastStatus={supplier:"aliexpress",connected:false,products:0,priced:0,
      error:"AliExpress App Key/Secret not saved — Boss Cloudflare secrets mein paste karein"};
    return {products:[],total:null,status:lastStatus};
  }
  const key=`ali|${q}|${page}|${size}|${sort}|${fallback}|${categoryId}`;
  const feed=!q&&!categoryId&&!fallback;
  const aliSort:Record<string,string>={deals:"min_price,asc","price-asc":"min_price,asc","price-desc":"max_price,desc",
    trending:"orders,desc",rating:"evaluation_rate,desc"};
  // Homepage feed: "hot products" total sirf ~11 deta tha. Broad keywords
  // page ke hisaab se rotate — har page bhara aur mukhtalif milega.
  const FEED_KEYWORDS=["phone accessories","wireless earbuds","smart watch","shoes","home gadgets","beauty essentials"];
  const keyword=(q||FEED_KEYWORDS[(Math.max(page,1)-1)%FEED_KEYWORDS.length]).slice(0,200);
  const r=await aliCall("aliexpress.ds.text.search",{
    keyWord:keyword,local:"en_US",countryCode:"PK",currency:"USD",
    ...(aliSort[sort]?{sortBy:aliSort[sort]}:{sortBy:"orders,desc"}),
    pageIndex:String(page),pageSize:String(Math.min(Math.max(size,1),50))});
  const wrap=r?.data?.aliexpress_ds_text_search_response||r?.data;
  const result=wrap?.data||wrap?.result||wrap;
  const err=r?.data?.error_response;
  if((err||!result)&&feed) return searchAliExpress(q,page,size,sort,true,categoryId);
  if(err||!result){
    const stale=pageCache.get(key);
    if(stale && stale.data.products.length) return stale.data; // 429/error par purana
    lastStatus={supplier:"aliexpress",connected:false,products:0,priced:0,
      error:err?`${err.code||"AliExpress error"}: ${err.msg||""}`.trim():(wrap?.resultMsg||wrap?.result_msg||"AliExpress authorization token chahiye")};
    return {products:[],total:null,status:lastStatus};
  }
  const list=extractProductList(result);
  const mapped=list.map((p:any)=>aliRow(p));
  const seenIds=new Set<string>();
  const products:Product[]=mapped.filter(p=>{
    if(p.priceCents<=0||!p.externalId||seenIds.has(p.id)) return false;
    if(isHaramText(`${p.name} ${p.category}`)) return false;
    seenIds.add(p.id); return true;
  });
  const totalRaw=pick(result,["totalCount","total_record_count","total_count","total","recordCount","count"])
    ??pick(wrap,["totalCount","total_record_count","total_count","total"]);
  const total=totalRaw!=null&&Number.isFinite(Number(totalRaw))?Number(totalRaw):null;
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
  // Total hai lekin products 0 — khaali page cache na karo, agli request retry kare.
  if(products.length||!total){
    if(pageCache.size>=PAGE_CACHE_MAX) pageCache.delete(pageCache.keys().next().value as string);
    pageCache.set(key,{at:Date.now(),data});
  }
  return data;
}

export type AliCategory = { id:string; name:string; parentId:string };
let catCache:{at:number;data:AliCategory[]}|null=null;
export async function getAliCategories():Promise<{categories:AliCategory[];total:number;connected:boolean;error?:string}>{
  if(catCache && Date.now()-catCache.at<CATEGORY_TTL)
    return {categories:catCache.data,total:catCache.data.length,connected:true};
  const staleCats=catCache; // error par purani categories chalengi
  const k=readKeys().aliexpress||{};
  if(!k.appKey||!k.appSecret)
    return {categories:[],total:0,connected:false,error:"AliExpress keys not saved — 5,900 categories keys ke baad live aayengi"};
  const r=await aliCall("aliexpress.ds.category.get",{parent_category_id:"0",language:"en"});
  const root=r?.data?.aliexpress_ds_category_get_response?.resp_result?.result
    ||r?.data?.aliexpress_ds_category_get_response?.result||r?.data;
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
  const categories=[...found.values()].filter(c=>!isHaramText(c.name));
  if(!categories.length){
    if(staleCats) return {categories:staleCats.data,total:staleCats.data.length,connected:true};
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
    profitPercent:currentMarkup, fromCache:false, remoteTotal:first.total };
}

export async function searchLiveCatalog(opts:{q?:string;category?:string;categoryId?:string;sort?:string;maxPrice?:number;minRating?:number;limit?:number;offset?:number}){
  const q=(opts.q||"").trim(); const cat=(opts.category||"").trim();
  const sort=opts.sort||"featured"; const max=opts.maxPrice||0;
  const limit=Math.min(Math.max(opts.limit||48,1),50); // AliExpress page max 50
  const offset=Math.max(opts.offset||0,0);
  const page=Math.floor(offset/limit)+1;
  const keyword=[q,cat].filter(Boolean).join(" ").trim();
  const remote=await searchAliExpress(opts.categoryId?q:keyword,page,limit,sort,false,opts.categoryId||"");
  const settings=await getSettings().catch(()=>null);
  const minRating=Math.min(5,Math.max(0,opts.minRating||0));
  let products=remote.products.filter(p=>
    (!max||p.priceCents<=max*100) &&
    (!minRating||p.rating>=minRating) &&
    (!settings?.minRating||p.rating>=settings.minRating) &&
    (!settings?.maxPriceCents||p.priceCents<=settings.maxPriceCents));
  // Homepage feed: admin pinned (featured) products sab se pehle.
  if(!q&&!cat&&!opts.categoryId&&offset===0){
    const featured=await listFeatured().catch(()=>[]);
    if(featured.length){
      const price=pricer();
      const pinned:Product[]=featured.filter(f=>f.costCents>0&&!isHaramText(`${f.name} ${f.category}`))
        .map(f=>({ id:f.id, name:f.name, description:f.name, category:f.category,
          ...price(f.costCents), stock:99, sku:`ALI-${f.externalId}`, imageUrl:f.imageUrl,
          rating:f.rating||4.5, soldCount:f.soldCount, source:"aliexpress",
          externalId:f.externalId, active:true }));
      const pinnedIds=new Set(pinned.map(p=>p.id));
      products=[...pinned,...products.filter(p=>!pinnedIds.has(p.id))].slice(0,limit);
    }
  }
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
    profitPercent:currentMarkup, syncedAt:lastSyncedAt, autoSync:AUTO_SYNC, fromCache:false,
    sources:[remote.status] as SourceStatus[] };
}

export async function getLiveProduct(id:string){
  await refreshMarkup();
  let product:Product|null=null;
  // Real-time: product/order price pehle fresh AliExpress API se verify;
  // API fail ho to sirf 60-second RAM cache fallback hai.
  if(id.startsWith("aliexpress-")){
    // Cache miss (doosra Worker isolate): AliExpress product-detail API try.
    const pid=id.slice("aliexpress-".length).replace(/[^0-9]/g,"");
    if(pid){
      const r=await aliCall("aliexpress.ds.product.get",{product_id:pid,ship_to_country:"PK",target_currency:"USD",target_language:"en"});
      const res=r?.data?.aliexpress_ds_product_get_response?.result||r?.data?.result;
      const base=res?.ae_item_base_info_dto; const skus=(res?.ae_item_sku_info_dtos||[])
        .map((x:any)=>({...x,_cents:moneyCents(x.offer_sale_price??x.sku_price),
          _stock:Number(x.sku_available_stock??x.s_k_u_available_stock)||0}))
        .filter((x:any)=>x._cents>0).sort((a:any,b:any)=>a._cents-b._cents);
      const best=skus.find((x:any)=>x._stock>0)||skus[0];
      const images=String(res?.ae_multimedia_info_dto?.image_urls||base?.image_urls||"")
        .split(/[;,]/).map((x:string)=>x.trim()).filter(Boolean);
      const desc=String(base?.mobile_detail||base?.detail||"")
        .replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,1500);
      const found=base?{...aliRow({itemId:base.product_id||pid,title:base.subject,
        targetSalePrice:best?best._cents/100:0,itemMainPic:images[0]||"",
        score:base.avg_evaluation_rating}),
        description:desc||base.subject||"", images,
        stock:skus.reduce((sum:number,x:any)=>sum+x._stock,0)||99,
        soldCount:Number(base.sales_count)||undefined,
        deliveryDays:res?.logistics_info_dto?.delivery_time?String(res.logistics_info_dto.delivery_time):undefined,
        skuId:best?.sku_id?String(best.sku_id):undefined,
        skuAttr:best?.sku_attr?String(best.sku_attr):undefined,
        variants:skus.slice(0,24).map((x:any)=>({
          skuId:x.sku_id?String(x.sku_id):undefined,
          skuAttr:String(x.sku_attr||"").slice(0,200),
          label:String(x.sku_attr||"").replace(/\d+:\d+#?/g,"").replace(/[;|]/g," · ").trim().slice(0,80)||"Standard",
          priceCents:pricer()(x._cents).priceCents,
          costCents:x._cents, stock:x._stock,
        }))}:null;
      const okFound=found&&found.priceCents>0&&!isHaramText(`${found.name} ${found.category}`)?found:null;
      if(okFound) product=okFound;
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
