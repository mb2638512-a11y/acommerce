import { NextResponse } from "next/server";
import { readDB, writeDB, isAdmin, readKeys, writeKeys, cleanText } from "@/lib/db";
import { testSupplier, SUPPLIERS } from "@/lib/suppliers";
import { getLiveCatalog, clearCatalogCache, catalogStats } from "@/lib/catalog";
import { listOrders, getOrder, updateOrder } from "@/lib/orders";
import { createSupplierOrder, supplierTracking } from "@/lib/ds";

// Admin: products APIs se live (RAM cache), storage mein sirf orders/settings/keys.
export async function GET(req:Request){
 if(!isAdmin(req)) return NextResponse.json({error:"Unauthorized"},{status:401});
 const db=readDB(); const keys=readKeys(); const orders=await listOrders(); const catalog=await getLiveCatalog(); const stats=catalogStats(catalog);
 const bySource=(s:string)=>catalog.products.filter(p=>p.source===s).length;
 return NextResponse.json({
  products:catalog.products.slice(0,50), productCount:stats.total, sellable:stats.sellable,
  unpriced:stats.unpriced, lowStock:stats.lowStock, storageProducts:0, syncedAt:catalog.syncedAt,
  orders,coupons:db.coupons,subscribers:db.subscribers,syncLogs:db.syncLogs,
  profitPercent:db.profitPercent,categories:stats.allCategories,
  suppliers:SUPPLIERS.map(s=>({name:s,connected:!!(keys[s]?.apiKey||keys[s]?.appKey),
    markupPercent:db.profitPercent,autoPush:!!keys[s]?.autoPush,
    products:bySource(s),lastSync:catalog.syncedAt})),
  services:[
   {name:"Museshop Storefront",type:"frontend",status:"online",detail:`${stats.sellable} sellable live products · ${stats.allCategories} categories`},
   {name:"Museshop Backend API",type:"backend",status:"online",detail:"Next.js API routes · owner-only admin"},
   {name:"Cloudflare Workers",type:"hosting",status:"online",detail:"museshop.omnitrade-agi.workers.dev"},
   {name:"Live Catalog (API, no product storage)",type:"catalog",status:"online",detail:`${stats.total} live products · ${stats.sellable} sellable · storage products 0`},
   {name:"Necessary Storage Only",type:"database",status:"online",detail:`${orders.length} orders · ${db.subscribers.length} subscribers · settings/keys`},
   {name:"AliExpress DS API",type:"supplier",status:keys.aliexpress?.appKey?"key-saved":"not-connected",detail:catalog.remoteTotal!=null?`${catalog.remoteTotal.toLocaleString()} AliExpress products (live API total)`:"keys paste karne par live hoga"},
   {name:"Payments",type:"payments",status:"online",detail:"1× Cash on Delivery · 1× Bank transfer"},
   {name:"GitHub",type:"code",status:"online",detail:"mb2638512-a11y/acommerce (Museshop code)"},
  ],
  charts:{
   productsBySource:Object.entries(catalog.products.reduce((a:any,p)=>{a[p.source]=(a[p.source]||0)+1;return a;},{})).map(([label,value])=>({label,value})),
   ordersByStatus:Object.entries(db.orders.reduce((a:any,o)=>{a[o.status]=(a[o.status]||0)+1;return a;},{})).map(([label,value])=>({label,value})),
   ordersByPayment:Object.entries(db.orders.reduce((a:any,o)=>{a[o.payment==="cod"?"Cash on Delivery":"Bank transfer"]=(a[o.payment==="cod"?"Cash on Delivery":"Bank transfer"]||0)+1;return a;},{})).map(([label,value])=>({label,value})),
   topCategories:Object.entries(catalog.products.reduce((a:any,p)=>{a[p.category]=(a[p.category]||0)+1;return a;},{})).map(([label,value])=>({label,value})).sort((a:any,b:any)=>b.value-a.value).slice(0,8),
  }});
}
export async function POST(req:Request){
 if(!isAdmin(req)) return NextResponse.json({error:"Unauthorized"},{status:401});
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
   // Key paste hote hi Boss ka 25% (global profitPercent) us key ke saath
   // stamp ho jata hai — us supplier ke har product par auto apply.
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
 if(b.action==="applyProfit"){ db.profitPercent=Math.min(500,Math.max(0,Number(b.percent)|0));
   const keys=readKeys(); let keysChanged=false;
   for(const s of SUPPLIERS){ if(keys[s]){ keys[s]={...keys[s],markupPercent:db.profitPercent}; keysChanged=true; } }
   if(keysChanged)writeKeys(keys); writeDB(db); clearCatalogCache();
   const catalog=await getLiveCatalog(true); const stats=catalogStats(catalog);
   return NextResponse.json({ok:true,profitPercent:db.profitPercent,count:stats.total,priced:stats.priced,unpriced:stats.unpriced,storageProducts:0}); }
 if(b.action==="addCoupon"){ const code=cleanText(b.code,40).toUpperCase(); if(!code) return NextResponse.json({error:"Coupon code chahiye"},{status:400}); db.coupons.unshift({code,percent:Math.min(90,Math.max(1,Number(b.percent)|0||10)),active:true}); writeDB(db); return NextResponse.json({ok:true}); }
 if(b.action==="orderStatus"){ const allowed=["pending","confirmed","shipped","delivered","cancelled"]; if(!allowed.includes(b.status)) return NextResponse.json({error:"Unknown status"},{status:400}); const ok=await updateOrder(String(b.id||""),{status:b.status}); return NextResponse.json({ok}); }
 if(b.action==="placeSupplierOrder"){
   // SIRF admin manual click; auto-pay kabhi nahi (supplier order unpaid banta hai).
   const o=await getOrder(String(b.id||""));
   if(!o) return NextResponse.json({error:"Order not found"},{status:404});
   if(o.supplierOrderId) return NextResponse.json({error:"Supplier order already placed",supplierOrderId:o.supplierOrderId},{status:409});
   if(o.status!=="confirmed") return NextResponse.json({error:"Order pehle confirmed karein, phir supplier order place hoga"},{status:400});
   const r=await createSupplierOrder(o);
   if(!r.supplierOrderId) return NextResponse.json({error:r.error||"Supplier order failed"},{status:502});
   await updateOrder(o.id,{supplierOrderId:r.supplierOrderId,status:"processing"});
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
 return NextResponse.json({error:"Unknown action"},{status:400});
}
