import { NextResponse } from "next/server"; import { readDB, writeDB, isAdmin, readKeys, writeKeys } from "@/lib/db"; import { testSupplier, searchSupplier, syncAll, importFound, SUPPLIERS } from "@/lib/suppliers";
export async function GET(req:Request){ if(!isAdmin(req)) return NextResponse.json({error:"Unauthorized"},{status:401}); const db=readDB(); const keys=readKeys();
 return NextResponse.json({products:db.products,orders:db.orders,coupons:db.coupons,subscribers:db.subscribers,syncLogs:db.syncLogs,profitPercent:db.profitPercent,categories:db.categories.length,suppliers:SUPPLIERS.map(s=>({name:s,connected:!!(keys[s]?.apiKey||keys[s]?.appKey),markupPercent:keys[s]?.markupPercent??40,autoPush:!!keys[s]?.autoPush,products:db.products.filter(p=>p.source===s).length,lastSync:db.syncLogs.find(l=>l.supplier===s)?.at||null})),
 services:[
  {name:"Museshop Storefront",type:"frontend",status:"online",detail:`${db.products.length} products · ${db.categories.length} categories`},
  {name:"Museshop Backend API",type:"backend",status:"online",detail:"Next.js API routes · owner-only admin"},
  {name:"Oracle Hub (separate project)",type:"hosting",status:"deploy-ready",detail:"OmniTrade-K3S-AMD-1GB · ~/museshop · systemd museshop"},
  {name:"Catalog Database",type:"database",status:"online",detail:`${db.products.length} products · ${db.orders.length} orders · ${db.subscribers.length} subscribers`},
  {name:"Printful API",type:"supplier",status:keys.printful?.apiKey?"key-saved":"not-connected",detail:`${db.products.filter(p=>p.source==="printful").length} synced products`},
  {name:"Printify API",type:"supplier",status:keys.printify?.apiKey?"key-saved":"not-connected",detail:`${db.products.filter(p=>p.source==="printify").length} synced products`},
  {name:"CJ Dropshipping API",type:"supplier",status:keys.cj?.apiKey?"key-saved":"not-connected",detail:`${db.products.filter(p=>p.source==="cj").length} synced products`},
  {name:"AliExpress DS API",type:"supplier",status:keys.aliexpress?.appKey?"key-saved":"not-connected",detail:`${db.products.filter(p=>p.source==="aliexpress").length} synced products`},
  {name:"Payments",type:"payments",status:"online",detail:"1× Cash on Delivery · 1× Bank transfer"},
  {name:"GitHub",type:"code",status:"online",detail:"mb2638512-a11y/acommerce (Museshop code)"},
 ],
 charts:{
  productsBySource:Object.entries(db.products.reduce((a:any,p)=>{a[p.source]=(a[p.source]||0)+1;return a;},{})).map(([label,value])=>({label,value})),
  ordersByStatus:Object.entries(db.orders.reduce((a:any,o)=>{a[o.status]=(a[o.status]||0)+1;return a;},{})).map(([label,value])=>({label,value})),
  ordersByPayment:Object.entries(db.orders.reduce((a:any,o)=>{a[o.payment==="cod"?"Cash on Delivery":"Bank transfer"]=(a[o.payment==="cod"?"Cash on Delivery":"Bank transfer"]||0)+1;return a;},{})).map(([label,value])=>({label,value})),
  topCategories:Object.entries(db.products.reduce((a:any,p)=>{a[p.category]=(a[p.category]||0)+1;return a;},{})).map(([label,value])=>({label,value})).sort((a:any,b:any)=>b.value-a.value).slice(0,8),
 }}); }
export async function POST(req:Request){ if(!isAdmin(req)) return NextResponse.json({error:"Unauthorized"},{status:401}); const b=await req.json(); const db=readDB();
 if(b.action==="saveKey"){ const keys=readKeys(); keys[b.supplier]={...keys[b.supplier],...b.key}; writeKeys(keys); return NextResponse.json({ok:true}); }
 if(b.action==="testAll"){ const results=[]; for(const s of SUPPLIERS) results.push(await testSupplier(s)); db.syncLogs.unshift({supplier:"all",message:results.map(r=>`${r.supplier}:${r.connected?"connected":"not connected"}`).join(", "),at:new Date().toISOString()}); writeDB(db); return NextResponse.json({results}); }
 if(b.action==="searchSuppliers"){ const out:any[]=[]; for(const s of SUPPLIERS){ try{ out.push(...await searchSupplier(s,b.q||"")); }catch{} } return NextResponse.json({results:out}); }
 if(b.action==="syncAll"){ return NextResponse.json({results:await syncAll()}); }
 if(b.action==="importFound"){ return NextResponse.json(importFound(b.found||[])); }
 if(b.action==="applyProfit"){ db.profitPercent=b.percent|0; for(const p of db.products) p.priceCents=Math.round(p.costCents*(1+db.profitPercent/100)); writeDB(db); return NextResponse.json({ok:true,count:db.products.length}); }
 if(b.action==="addCoupon"){ db.coupons.unshift({code:String(b.code).toUpperCase(),percent:b.percent|0,active:true}); writeDB(db); return NextResponse.json({ok:true}); }
 if(b.action==="orderStatus"){ const o=db.orders.find(x=>x.id===b.id); if(o)o.status=b.status; writeDB(db); return NextResponse.json({ok:true}); }
 if(b.action==="updateProduct"){ const p=db.products.find(x=>x.id===b.id); if(p)Object.assign(p,b.patch); writeDB(db); return NextResponse.json({ok:true}); }
 return NextResponse.json({error:"Unknown action"},{status:400}); }
