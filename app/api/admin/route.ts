import { NextResponse } from "next/server";
import { readDB, writeDB, isAdmin, readKeys, writeKeys } from "@/lib/db";
import { testSupplier, SUPPLIERS } from "@/lib/suppliers";
import { getLiveCatalog, clearCatalogCache, catalogStats } from "@/lib/catalog";

// Admin: products APIs se live (RAM cache), storage mein sirf orders/settings/keys.
export async function GET(req:Request){
 if(!isAdmin(req)) return NextResponse.json({error:"Unauthorized"},{status:401});
 const db=readDB(); const keys=readKeys(); const catalog=await getLiveCatalog(); const stats=catalogStats(catalog);
 const bySource=(s:string)=>catalog.products.filter(p=>p.source===s).length;
 return NextResponse.json({
  products:catalog.products.slice(0,50), productCount:stats.total, sellable:stats.sellable,
  unpriced:stats.unpriced, lowStock:stats.lowStock, storageProducts:0, syncedAt:catalog.syncedAt,
  orders:db.orders,coupons:db.coupons,subscribers:db.subscribers,syncLogs:db.syncLogs,
  profitPercent:db.profitPercent,categories:stats.allCategories,
  suppliers:SUPPLIERS.map(s=>({name:s,connected:!!(keys[s]?.apiKey||keys[s]?.appKey),
    markupPercent:keys[s]?.markupPercent??db.profitPercent,autoPush:!!keys[s]?.autoPush,
    products:bySource(s),lastSync:catalog.syncedAt})),
  services:[
   {name:"Museshop Storefront",type:"frontend",status:"online",detail:`${stats.sellable} sellable live products · ${stats.allCategories} categories`},
   {name:"Museshop Backend API",type:"backend",status:"online",detail:"Next.js API routes · owner-only admin"},
   {name:"Oracle Hub (separate project)",type:"hosting",status:"deploy-ready",detail:"OmniTrade-K3S-AMD-1GB · ~/museshop · systemd museshop"},
   {name:"Live Catalog (API, no product storage)",type:"catalog",status:"online",detail:`${stats.total} live products · ${stats.sellable} sellable · storage products 0`},
   {name:"Necessary Storage Only",type:"database",status:"online",detail:`${db.orders.length} orders · ${db.subscribers.length} subscribers · settings/keys`},
   {name:"Printful API",type:"supplier",status:keys.printful?.apiKey?"key-saved":"live-public",detail:`${bySource("printful")} live products`},
   {name:"Printify API",type:"supplier",status:keys.printify?.apiKey?"key-saved":"live-public",detail:`${bySource("printify")} live products/blueprints`},
   {name:"CJ Dropshipping API",type:"supplier",status:keys.cj?.apiKey?"key-saved":"not-connected",detail:`${bySource("cj")} live products`},
   {name:"AliExpress DS API",type:"supplier",status:keys.aliexpress?.appKey?"key-saved":"not-connected",detail:`${bySource("aliexpress")} live products`},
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
 const b=await req.json(); const db=readDB();
 if(b.action==="saveKey"){ const keys=readKeys(); keys[b.supplier]={...keys[b.supplier],...b.key}; writeKeys(keys); clearCatalogCache(); return NextResponse.json({ok:true}); }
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
 if(b.action==="applyProfit"){ db.profitPercent=b.percent|0;
   const keys=readKeys(); let keysChanged=false;
   for(const s of SUPPLIERS){ if(keys[s]){ keys[s]={...keys[s],markupPercent:db.profitPercent}; keysChanged=true; } }
   if(keysChanged)writeKeys(keys); writeDB(db); clearCatalogCache();
   const catalog=await getLiveCatalog(true); const stats=catalogStats(catalog);
   return NextResponse.json({ok:true,profitPercent:db.profitPercent,count:stats.total,priced:stats.priced,unpriced:stats.unpriced,storageProducts:0}); }
 if(b.action==="addCoupon"){ db.coupons.unshift({code:String(b.code).toUpperCase(),percent:b.percent|0,active:true}); writeDB(db); return NextResponse.json({ok:true}); }
 if(b.action==="orderStatus"){ const o=db.orders.find(x=>x.id===b.id); if(o)o.status=b.status; writeDB(db); return NextResponse.json({ok:true}); }
 return NextResponse.json({error:"Unknown action"},{status:400});
}
