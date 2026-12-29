import { NextResponse } from "next/server";
import { readDB, writeDB, isAdmin, readKeys, writeKeys, cleanText } from "@/lib/db";
import { testSupplier, SUPPLIERS } from "@/lib/suppliers";
import { getLiveCatalog, clearCatalogCache, catalogStats } from "@/lib/catalog";
import { listOrders, getOrder, updateOrder } from "@/lib/orders";
import { placeSupplierOrder, supplierTracking } from "@/lib/ds";
import { getSettings, saveSettings, listFeatured, pinProduct, unpinProduct, listCoupons, addCoupon } from "@/lib/settings";
import { searchAliExpress, getAliCategories, categorySyncStatus, expandCategoryBatch, syncFeedNames } from "@/lib/catalog";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { listQuestions, answerQuestion } from "@/lib/questions";


// CORS: sirf alag admin site + localhost. Password header x-admin-password.
const ADMIN_ORIGINS=new Set([
 "https://museshop-admin.omnitrade-agi.workers.dev",
 "http://localhost:3000","http://localhost:5173","http://localhost:8080",
 "http://127.0.0.1:3000","http://127.0.0.1:5173","http://127.0.0.1:8080",
]);
function corsHeaders(req:Request):Record<string,string>{
 const origin=req.headers.get("origin")||"";
 if(!ADMIN_ORIGINS.has(origin)) return {};
 return {"Access-Control-Allow-Origin":origin,"Vary":"Origin",
  "Access-Control-Allow-Methods":"GET,POST,OPTIONS",
  "Access-Control-Allow-Headers":"Content-Type,x-admin-password",
  "Access-Control-Max-Age":"86400"};
}
export async function OPTIONS(req:Request){
 return new NextResponse(null,{status:204,headers:corsHeaders(req)});
}
async function withCors(req:Request,fn:()=>Promise<NextResponse>){
 const res=await fn();
 for(const [k,v] of Object.entries(corsHeaders(req))) res.headers.set(k,v);
 return res;
}

// Admin: products APIs se live (RAM cache), storage mein sirf orders/settings/keys.
async function getAdmin(req:Request){
 if(!rateLimit(`admin:${clientIp(req)}`,120,60_000))
   return NextResponse.json({error:"Too many requests"},{status:429});
 // Admin locked hai ya nahi — password value kabhi nahi, sirf boolean.
 if(new URL(req.url).searchParams.get("check")==="1")
   return NextResponse.json({adminConfigured:Boolean(process.env.ADMIN_PASSWORD&&process.env.ADMIN_PASSWORD.length>=8)});
 if(!isAdmin(req)) return NextResponse.json({error:"Unauthorized"},{status:401});
 const db=readDB(); const keys=readKeys(); const orders=await listOrders(); const catalog=await getLiveCatalog(); const stats=catalogStats(catalog);
 const settings=await getSettings(); const featured=await listFeatured();
 const questions=await listQuestions().catch(()=>[]);
 const cats=await getAliCategories(8000).catch(()=>null);
 const paidOrders=orders.filter(o=>o.paidAt);
 const supplierCostOf=(o:any)=>o.items.reduce((sum:number,i:any)=>sum+(i.costCents||0)*i.qty,0)+(o.freightCents||0);
 const supplierQueue=orders.filter(o=>o.supplierOrderId&&!o.supplierPaidAt&&o.status!=="cancelled");
 const dashboard={
  totalOrders:orders.length, paidOrders:paidOrders.length,
  revenueCents:paidOrders.reduce((sum,o)=>sum+o.totalCents,0),
  supplierCostCents:paidOrders.reduce((sum,o)=>sum+supplierCostOf(o),0),
  profitCents:paidOrders.reduce((sum,o)=>sum+o.totalCents-supplierCostOf(o)-o.items.reduce((s:number,i:any)=>s+(i.feeCents||0)*i.qty,0),0),
  pendingSupplierPayments:supplierQueue.length,
  pendingSupplierAmountCents:supplierQueue.reduce((sum,o)=>sum+supplierCostOf(o),0),
  shipped:orders.filter(o=>o.status==="shipped").length,
  delivered:orders.filter(o=>o.status==="delivered").length,
  pending:orders.filter(o=>o.status==="pending").length,
  confirmed:orders.filter(o=>o.status==="confirmed").length,
  processing:orders.filter(o=>o.status==="processing").length,
  productsLive:stats.total, categories:cats?.total||stats.allCategories,
  // Live catalog access hai, stored products 0 (111M storage sync nahi hota).
  catalogMode:"live", storedProducts:0,
  categoriesDeep:!!cats?.deep, categoriesSyncing:!!cats?.syncing,
  // Deep sync asal status: total/expanded/pending/last sync/feed totals.
  sync:await categorySyncStatus().catch(()=>null),
 };
 const bySource=(s:string)=>catalog.products.filter(p=>p.source===s).length;
 return NextResponse.json({
  products:catalog.products.slice(0,50), productCount:stats.total, sellable:stats.sellable,
  unpriced:stats.unpriced, lowStock:stats.lowStock, storageProducts:0, syncedAt:catalog.syncedAt,
  orders,questions,coupons:await listCoupons(),subscribers:db.subscribers,syncLogs:db.syncLogs,
  profitPercent:settings.marginMidPercent,categories:dashboard.categories,settings,featured,dashboard,
  suppliers:SUPPLIERS.map(s=>({name:s,connected:!!(keys[s]?.apiKey||keys[s]?.appKey),
    markupPercent:db.profitPercent,autoPush:!!keys[s]?.autoPush,
    products:bySource(s),lastSync:catalog.syncedAt})),
  services:[
   {name:"Museshop Storefront",type:"frontend",status:"online",detail:`${stats.sellable} sellable live products · ${dashboard.categories} categories`},
   {name:"Museshop Backend API",type:"backend",status:"online",detail:"Next.js API routes · owner-only admin"},
   {name:"Cloudflare Workers",type:"hosting",status:"online",detail:"museshop.omnitrade-agi.workers.dev"},
   {name:"Live Catalog (API, no product storage)",type:"catalog",status:"online",detail:`${stats.total} live products · ${stats.sellable} sellable · storage products 0`},
   {name:"Necessary Storage Only",type:"database",status:"online",detail:`${orders.length} orders · ${db.subscribers.length} subscribers · settings/keys`},
   {name:"AliExpress DS API",type:"supplier",status:keys.aliexpress?.appKey?"key-saved":"not-connected",detail:catalog.remoteTotal!=null?`${catalog.remoteTotal.toLocaleString()} AliExpress products (live API total)`:"keys paste karne par live hoga"},
   {name:"Payments",type:"payments",status:"online",detail:"Card (Stripe) · Bank transfer · prepaid only"},
   {name:"GitHub",type:"code",status:"online",detail:"mb2638512-a11y/acommerce (Museshop code)"},
  ],
  charts:{
   productsBySource:Object.entries(catalog.products.reduce((a:any,p)=>{a[p.source]=(a[p.source]||0)+1;return a;},{})).map(([label,value])=>({label,value})),
   ordersByStatus:Object.entries(orders.reduce((a:any,o)=>{a[o.status]=(a[o.status]||0)+1;return a;},{})).map(([label,value])=>({label,value})),
   ordersByPayment:Object.entries(orders.reduce((a:any,o:any)=>{const k=o.payment==="card"?"Card":o.payment==="cod"?"Cash on Delivery (old)":"Bank transfer";a[k]=(a[k]||0)+1;return a;},{})).map(([label,value])=>({label,value})),
   topCategories:Object.entries(catalog.products.reduce((a:any,p)=>{a[p.category]=(a[p.category]||0)+1;return a;},{})).map(([label,value])=>({label,value})).sort((a:any,b:any)=>b.value-a.value).slice(0,8),
  }});
}
async function postAdmin(req:Request){
 // Password guessing slow karo: galat koshishon par sakht limit.
 if(!isAdmin(req)){
   if(!rateLimit(`admin-fail:${clientIp(req)}`,10,5*60_000))
     return NextResponse.json({error:"Too many attempts. Try again later."},{status:429});
   return NextResponse.json({error:"Unauthorized"},{status:401});
 }
 if(!rateLimit(`admin:${clientIp(req)}`,120,60_000))
   return NextResponse.json({error:"Too many requests"},{status:429});
 if(false) return NextResponse.json({error:"Unauthorized"},{status:401});
 let b:any; try{ b=await req.json(); }catch{ return NextResponse.json({error:"Invalid request"},{status:400}); }
 const db=readDB();
 if(b.action==="saveKey"){
   // Allowlist: sirf known suppliers/fields, prototype-pollution safe.
   if(!SUPPLIERS.includes(b.supplier)) return NextResponse.json({error:"Unknown supplier"},{status:400});
   const allowed=["apiKey","appKey","appSecret","accessToken","trackingId"] as const;
   const clean:Record<string,string>={};
   for(const f of allowed){ const v=cleanText(b.key?.[f],500); if(v) clean[f]=v; }
   if(!Object.keys(clean).length) return NextResponse.json({error:"No key provided"},{status:400});
   const keys=readKeys();
   // Key paste hote hi pricing model (margin tiers, lib/pricing.ts) us
   // supplier ke har product par auto apply hota hai.
   keys[b.supplier]={...keys[b.supplier],...clean,markupPercent:db.profitPercent};
   writeKeys(keys); clearCatalogCache();
   return NextResponse.json({ok:true,supplier:b.supplier,markupPercent:db.profitPercent}); }
 if(b.action==="testAll"){ const results=[]; for(const s of SUPPLIERS) results.push(await testSupplier(s));
   db.syncLogs.unshift({supplier:"all",message:results.map(r=>`${r.supplier}:${r.connected?"connected":"not connected"}`).join(", "),at:new Date().toISOString()});
   writeDB(db); return NextResponse.json({results}); }
 if(b.action==="searchSuppliers"){ const q=String(b.q||"").toLowerCase(); const catalog=await getLiveCatalog();
   const results=catalog.products.filter(p=>!q||p.name.toLowerCase().includes(q)||p.category.toLowerCase().includes(q))
     .slice(0,50).map(p=>({supplier:p.source,externalId:p.externalId,name:p.name,imageUrl:p.imageUrl,priceCents:p.priceCents,active:p.active}));
   return NextResponse.json({results,live:true,storageProducts:0}); }
 if(b.action==="syncAll"){ const catalog=await getLiveCatalog(true); const stats=catalogStats(catalog);
   db.syncLogs.unshift({supplier:"all",message:`Live API sync: ${stats.total} products (${stats.sellable} sellable), storage products 0`,at:catalog.syncedAt});
   writeDB(db);
   return NextResponse.json({results:catalog.sources,total:stats.total,sellable:stats.sellable,unpriced:stats.unpriced,storageProducts:0,syncedAt:catalog.syncedAt}); }
 if(b.action==="applyProfit"){ db.profitPercent=Math.min(90,Math.max(0,Number(b.percent)||0));
   // Legacy action: ab flat markup nahi, darmiyane tier ka net margin set hota hai.
   await saveSettings({marginMidPercent:db.profitPercent,markupPercent:db.profitPercent});
   const keys=readKeys(); let keysChanged=false;
   for(const s of SUPPLIERS){ if(keys[s]){ keys[s]={...keys[s],markupPercent:db.profitPercent}; keysChanged=true; } }
   if(keysChanged)writeKeys(keys); writeDB(db); clearCatalogCache();
   const catalog=await getLiveCatalog(true); const stats=catalogStats(catalog);
   return NextResponse.json({ok:true,profitPercent:db.profitPercent,count:stats.total,priced:stats.priced,unpriced:stats.unpriced,storageProducts:0}); }
 if(b.action==="addCoupon"){ const code=cleanText(b.code,40).toUpperCase(); if(!code) return NextResponse.json({error:"Coupon code chahiye"},{status:400}); await addCoupon(code,Math.min(90,Math.max(1,Number(b.percent)|0||10))); return NextResponse.json({ok:true}); }
 if(b.action==="orderStatus"){ const allowed=["pending","confirmed","processing","shipped","delivered","cancelled"]; if(!allowed.includes(b.status)) return NextResponse.json({error:"Unknown status"},{status:400}); const ok=await updateOrder(String(b.id||""),{status:b.status}); return NextResponse.json({ok}); }
 if(b.action==="placeSupplierOrder"){
   // SIRF admin manual click; auto-pay kabhi nahi (supplier order unpaid banta hai).
   const o=await getOrder(String(b.id||""));
   if(!o) return NextResponse.json({error:"Order not found"},{status:404});
   if(o.supplierOrderId) return NextResponse.json({error:"Supplier order already placed",supplierOrderId:o.supplierOrderId},{status:409});
   if(o.status!=="confirmed") return NextResponse.json({error:"Order pehle confirmed karein, phir supplier order place hoga"},{status:400});
   const r=await placeSupplierOrder(o);
   if(!r.supplierOrderId) return NextResponse.json({error:r.error||"Supplier order failed"},{status:502});
   return NextResponse.json({ok:true,supplierOrderId:r.supplierOrderId}); }
 if(b.action==="syncTracking"){
   const o=await getOrder(String(b.id||""));
   if(!o) return NextResponse.json({error:"Order not found"},{status:404});
   if(!o.supplierOrderId) return NextResponse.json({error:"Supplier order abhi place nahi hua"},{status:400});
   const t=await supplierTracking(o.supplierOrderId);
   if(t.error&&!t.trackingNumber) return NextResponse.json({error:t.error},{status:502});
   await updateOrder(o.id,{trackingNumber:t.trackingNumber,trackingStatus:t.status,
     ...(t.trackingNumber&&o.status!=="delivered"?{status:"shipped"}:{})});
   return NextResponse.json({ok:true,...t}); }
 if(b.action==="saveSettings"){
   const next=await saveSettings({
     ...(b.markupPercent!=null?{markupPercent:Number(b.markupPercent)}:{}),
     ...(b.marginLowPercent!=null?{marginLowPercent:Number(b.marginLowPercent)}:{}),
     ...(b.marginMidPercent!=null?{marginMidPercent:Number(b.marginMidPercent)}:{}),
     ...(b.marginHighPercent!=null?{marginHighPercent:Number(b.marginHighPercent)}:{}),
     ...(b.paymentFeePercent!=null?{paymentFeePercent:Number(b.paymentFeePercent)}:{}),
     ...(b.freightBufferPercent!=null?{freightBufferPercent:Number(b.freightBufferPercent)}:{}),
     ...(b.freightMinCents!=null?{freightMinCents:Number(b.freightMinCents)}:{}),
     ...(b.freightMaxCents!=null?{freightMaxCents:Number(b.freightMaxCents)}:{}),
     ...(b.autoPlaceSupplierOrder!=null?{autoPlaceSupplierOrder:Boolean(b.autoPlaceSupplierOrder)}:{}),
     ...(b.autoTrackingSync!=null?{autoTrackingSync:Boolean(b.autoTrackingSync)}:{}),
     ...(b.minRating!=null?{minRating:Number(b.minRating)}:{}),
     ...(b.maxPriceCents!=null?{maxPriceCents:Number(b.maxPriceCents)}:{}),
   });
   db.profitPercent=next.markupPercent; writeDB(db); clearCatalogCache();
   return NextResponse.json({ok:true,settings:next}); }
 if(b.action==="searchProducts"){
   const page=await searchAliExpress(cleanText(b.q,200),Math.max(1,Number(b.page)||1),50,
     cleanText(b.sort,30)||"trending");
   return NextResponse.json({products:page.products,total:page.total,status:page.status}); }
 if(b.action==="pinProduct"){
   const p=b.product||{}; const id=cleanText(p.id,120);
   if(!id||!(Number(p.costCents)>0)) return NextResponse.json({error:"Product snapshot incomplete"},{status:400});
   await pinProduct({ id, externalId:cleanText(p.externalId,40),
     name:cleanText(p.name,300), category:cleanText(p.category,120),
     imageUrl:cleanText(p.imageUrl,600), costCents:Math.round(Number(p.costCents)),
     rating:Number(p.rating)||0, soldCount:Number(p.soldCount)||undefined,
     pinnedAt:new Date().toISOString() });
   clearCatalogCache();
   return NextResponse.json({ok:true,featured:await listFeatured()}); }
 if(b.action==="unpinProduct"){ await unpinProduct(cleanText(b.id,120)); clearCatalogCache();
   return NextResponse.json({ok:true,featured:await listFeatured()}); }
 if(b.action==="markSupplierPaid"){
   const ok=await updateOrder(String(b.id||""),{supplierPaidAt:new Date().toISOString()});
   return NextResponse.json({ok}); }
 if(b.action==="refundNote"){
   const o=await getOrder(String(b.id||""));
   if(!o) return NextResponse.json({error:"Order not found"},{status:404});
   const note=cleanText(b.note,300);
   await updateOrder(o.id,{adminNote:`Refund: ${note||"requested"}`.slice(0,300)});
   return NextResponse.json({ok:true}); }
 if(b.action==="syncAllTracking"){
   const all=await listOrders();
   const targets=all.filter(o=>o.supplierOrderId&&["processing","shipped"].includes(o.status));
   let synced=0,failed=0;
   for(const o of targets){
     try{
       const t=await supplierTracking(o.supplierOrderId!);
       if(t.trackingNumber||t.status){
         await updateOrder(o.id,{trackingNumber:t.trackingNumber||o.trackingNumber,
           trackingStatus:t.status||o.trackingStatus,
           ...(t.trackingNumber&&o.status!=="delivered"?{status:"shipped"}:{})});
         synced++;
       } else failed++;
     }catch{ failed++; }
   }
   return NextResponse.json({ok:true,checked:targets.length,synced,failed}); }
 if(b.action==="syncCategories"){
   // Admin manual deep-sync batch (automation bhi har run mein yahi karta hai).
   const batch=await expandCategoryBatch(60);
   await syncFeedNames().catch(()=>[]);
   return NextResponse.json({ok:true,batch,sync:await categorySyncStatus().catch(()=>null)}); }
 if(b.action==="answerQuestion"){
   const ok=await answerQuestion(cleanText(b.id,40),cleanText(b.answer,1000));
   return NextResponse.json({ok,questions:await listQuestions().catch(()=>[])}); }
 return NextResponse.json({error:"Unknown action"},{status:400});
}

export async function GET(req:Request){ return withCors(req,()=>getAdmin(req)); }
export async function POST(req:Request){ return withCors(req,()=>postAdmin(req)); }
