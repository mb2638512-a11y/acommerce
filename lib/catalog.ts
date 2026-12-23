import { readDB, readKeys, type Product } from "./db";

// Museshop live catalog — products storage mein NAHI jate.
// Har sync par products seedha APIs se aate hain:
//   DummyJSON (catalog) · Printful · Printify · CJ (key) · AliExpress (DS approval)
// Sirf RAM mein short cache hai taake har page load par hazaron API calls na hon;
// server restart = cache khatam, products phir API se live. Zero kharcha:
// public catalog APIs free hain, supplier keys Boss Admin mein paste karta hai.
// Sell price har product par: cost + profit% (default 25%).

export type SourceStatus = { supplier:string; connected:boolean; products:number; priced:number; detail?:string; error?:string };
export type LiveCatalog = { products:Product[]; sources:SourceStatus[]; syncedAt:string; profitPercent:number; fromCache:boolean };

const TTL = Math.max(60_000, Number(process.env.CATALOG_TTL_MS || 60 * 60_000));
type Cache = { at:number; data:LiveCatalog; promise?:Promise<LiveCatalog> };
const g = globalThis as any;
const cache: Cache = g.__museshopCatalog || (g.__museshopCatalog = { at:0, data:null });

export function clearCatalogCache(){ cache.at = 0; cache.data = null as any; cache.promise = undefined; }
export function catalogCacheStatus(){ return cache.data ? { syncedAt:cache.data.syncedAt, products:cache.data.products.length } : null; }

const strip = (s="") => String(s).replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
async function getJSON(url:string, init:RequestInit={}, tries=3){
  for(let i=0;i<tries;i++){
    try{
      const r = await fetch(url,{...init,headers:{"User-Agent":"Museshop/1.0",...(init.headers||{})},cache:"no-store"});
      const t = await r.text(); let d:any; try{d=JSON.parse(t)}catch{d=null}
      if(r.ok) return {ok:true,status:r.status,data:d};
      if(r.status===429){ await new Promise(s=>setTimeout(s,1500*(i+1))); continue; }
      return {ok:false,status:r.status,data:d};
    }catch{ await new Promise(s=>setTimeout(s,800*(i+1))); }
  }
  return {ok:false,status:0,data:null};
}

function pricer(source:string){
  const db=readDB(); const markup=readKeys()[source]?.markupPercent ?? db.profitPercent;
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

async function fetchCatalog():Promise<{products:Product[];status:SourceStatus}>{
  const price=pricer("catalog");
  const r=await getJSON("https://dummyjson.com/products?limit=0");
  const list=r.data?.products||[];
  const products:Product[]=list.map((p:any)=>row("catalog",`p${p.id}`,{ name:p.title, description:p.description, category:p.category,
    ...price(Math.round(p.price*100)), stock:p.stock??50, sku:p.sku||`MS-${p.id}`, imageUrl:p.thumbnail, rating:p.rating||4.5 }));
  return { products, status:{supplier:"catalog",connected:!!list.length,products:products.length,priced:products.filter(p=>p.priceCents>0).length,
    detail:list.length?"DummyJSON live catalog":"DummyJSON unreachable", error:list.length?undefined:"Catalog API unreachable"} };
}

async function fetchPrintful():Promise<{products:Product[];status:SourceStatus}>{
  const price=pricer("printful");
  // Fast live catalog: price ke saath paginated API (612 detail calls nahi).
  const cats=await getJSON("https://api.printful.com/categories");
  const catTitle=new Map<number,string>((cats.data?.result?.categories||[]).map((c:any)=>[c.id,c.title]));
  const first=await getJSON("https://api.printful.com/catalog/products?limit=100&offset=0");
  const total=first.data?.result?.pagination?.totalCount||0;
  if(!total) return {products:[],status:{supplier:"printful",connected:false,products:0,priced:0,error:"Printful catalog unreachable"}};
  const offsets=[]; for(let o=100;o<total;o+=100) offsets.push(o);
  const pages=await Promise.all(offsets.map(o=>getJSON(`https://api.printful.com/catalog/products?limit=100&offset=${o}`)));
  const seen=new Map<string,Product>();
  for(const page of [first,...pages]) for(const p of (page.data?.result?.products||[])){
    if(!(p.price>0)) continue;
    seen.set(String(p.id),row("printful",String(p.id),{ name:p.display_name, description:strip(p.description).slice(0,600)||p.display_name,
      category:catTitle.get(p.category_id)||"Print-on-Demand", ...price(Math.round(p.price*100)), sku:`PF-${p.id}`, imageUrl:p.image_url }));
  }
  const products=[...seen.values()];
  return { products, status:{supplier:"printful",connected:true,products:products.length,priced:products.filter(p=>p.priceCents>0).length,
    detail:`Printful live catalog ${products.length} priced products`} };
}

async function fetchPrintify():Promise<{products:Product[];status:SourceStatus}>{
  const price=pricer("printify"); const k=readKeys().printify||{};
  const products:Product[]=[]; let shopCount=0;
  if(k.apiKey){
    const shops=await getJSON("https://api.printify.com/v1/shops.json",{headers:{Authorization:`Bearer ${k.apiKey}`}});
    for(const shop of (Array.isArray(shops.data)?shops.data:[])){
      for(let page=1;page<=100;page++){
        const r=await getJSON(`https://api.printify.com/v1/shops/${shop.id}/products.json?limit=50&page=${page}`,{headers:{Authorization:`Bearer ${k.apiKey}`}});
        const list=r.data?.data||[]; if(!list.length) break;
        for(const p of list){ const v=p.variants?.[0]||{}; const cost=v.cost||v.price||0;
          products.push(row("printify",String(p.id),{ name:p.title, description:strip(p.description).slice(0,600)||p.title,
            category:"Print-on-Demand", ...price(cost), imageUrl:p.images?.[0]?.src||"", active:cost>0 })); shopCount++; }
        if(list.length<50) break;
      }
    }
  }
  // Public blueprint catalog live — cost public nahi, is liye inactive/price 0,
  // jhooti price nahi. Boss key + shop sync par priced shop products upar aate hain.
  const bp=await getJSON("https://api.printify.com/v1/catalog/blueprints.json",
    k.apiKey?{headers:{Authorization:`Bearer ${k.apiKey}`}}:{},5);
  const blueprints=Array.isArray(bp.data)?bp.data:[];
  for(const b of blueprints) products.push(row("printify",`bp-${b.id}`,{ name:b.brand?`${b.title} — ${b.brand}`:b.title,
    description:strip(b.description).slice(0,600)||b.title, category:"Print-on-Demand",
    costCents:0,priceCents:0,compareAtCents:0,stock:0,sku:`PY-${b.id}`,imageUrl:b.images?.[0]||"",active:false }));
  return { products, status:{supplier:"printify",connected:!!k.apiKey||blueprints.length>0,products:products.length,
    priced:products.filter(p=>p.priceCents>0).length,
    detail:shopCount?`Printify shop ${shopCount} priced + ${blueprints.length} blueprints live`
      :blueprints.length?`Printify ${blueprints.length} blueprints live (inactive — cost Boss key/shop se)`
      :"Printify API key chahiye — Admin mein key paste karte hi live",
    error:blueprints.length||shopCount?undefined:(k.apiKey?"Printify catalog unreachable":"No API key saved")} };
}

async function fetchCJ():Promise<{products:Product[];status:SourceStatus}>{
  const k=readKeys().cj||{};
  if(!k.apiKey) return {products:[],status:{supplier:"cj",connected:false,products:0,priced:0,error:"No API key saved"}};
  const price=pricer("cj");
  const auth=await getJSON("https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken",
    {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({apiKey:k.apiKey})});
  const token=auth.data?.data?.accessToken;
  if(!token) return {products:[],status:{supplier:"cj",connected:false,products:0,priced:0,error:auth.data?.message||"CJ auth failed"}};
  const products:Product[]=[];
  for(let page=1;page<=20;page++){
    const r=await getJSON(`https://developers.cjdropshipping.com/api2.0/v1/product/list?pageNum=${page}&pageSize=50`,{headers:{"CJ-Access-Token":token}});
    const list=r.data?.data?.list||[]; if(!list.length) break;
    for(const p of list) products.push(row("cj",String(p.pid),{ name:p.productNameEn, category:p.categoryName||"cj",
      imageUrl:p.productImage, ...price(Math.round(parseFloat(p.sellPrice||"0")*100)) }));
    if(list.length<50) break;
  }
  return { products, status:{supplier:"cj",connected:true,products:products.length,priced:products.filter(p=>p.priceCents>0).length,
    detail:`CJ live catalog ${products.length} products`} };
}

async function fetchAliExpress():Promise<{products:Product[];status:SourceStatus}>{
  const k=readKeys().aliexpress||{};
  // AliExpress catalog feed DS approval ke baghair nahi milta — honestly 0.
  return { products:[], status:{supplier:"aliexpress",connected:!!(k.appKey&&k.appSecret),products:0,priced:0,
    detail:k.appKey?"Key saved — DS feed approval ke baad live products":"App Key/Secret not saved",
    error:k.appKey?undefined:"App Key/Secret not saved"} };
}

async function buildCatalog():Promise<LiveCatalog>{
  const parts=await Promise.all([fetchCatalog(),fetchPrintful(),fetchPrintify(),fetchCJ(),fetchAliExpress()]);
  const byId=new Map<string,Product>();
  for(const part of parts) for(const p of part.products) if(!byId.has(p.id)) byId.set(p.id,p);
  const products=[...byId.values()];
  if(!products.length && cache.data) return { ...cache.data, fromCache:true };
  return { products, sources:parts.map(p=>p.status), syncedAt:new Date().toISOString(),
    profitPercent:readDB().profitPercent, fromCache:false };
}

export async function getLiveCatalog(force=false):Promise<LiveCatalog>{
  if(!force && cache.data && Date.now()-cache.at<TTL) return { ...cache.data, fromCache:true };
  if(cache.promise && !force) return cache.promise;
  // Stale-while-revalidate: purana RAM cache foran, fresh API sync background mein.
  if(!force && cache.data){ void getLiveCatalog(true).catch(()=>{}); return { ...cache.data, fromCache:true }; }
  cache.promise=buildCatalog().then(data=>{ cache.data=data; cache.at=Date.now(); cache.promise=undefined; return data; })
    .catch(e=>{ cache.promise=undefined; if(cache.data) return { ...cache.data, fromCache:true }; throw e; });
  return cache.promise;
}
export async function getLiveProduct(id:string){
  const {products}=await getLiveCatalog();
  const product=products.find(p=>p.id===id && p.active && p.priceCents>0) || null;
  const related=product?products.filter(p=>p.active&&p.priceCents>0&&p.category===product.category&&p.id!==id).slice(0,4):[];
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
