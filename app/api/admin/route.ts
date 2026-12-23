import { NextResponse } from "next/server"; import { readDB, writeDB, isAdmin, readKeys, writeKeys } from "@/lib/db"; import { testSupplier, searchSupplier, syncAll, importFound, SUPPLIERS } from "@/lib/suppliers";
export async function GET(req:Request){ if(!isAdmin(req)) return NextResponse.json({error:"Unauthorized"},{status:401}); const db=readDB(); const keys=readKeys();
 return NextResponse.json({products:db.products,orders:db.orders,coupons:db.coupons,subscribers:db.subscribers,syncLogs:db.syncLogs,profitPercent:db.profitPercent,categories:db.categories.length,suppliers:SUPPLIERS.map(s=>({name:s,connected:!!(keys[s]?.apiKey||keys[s]?.appKey),markupPercent:keys[s]?.markupPercent??40,autoPush:!!keys[s]?.autoPush}))}); }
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
