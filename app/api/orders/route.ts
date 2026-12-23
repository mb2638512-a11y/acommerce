import { NextResponse } from "next/server"; import { readDB, writeDB } from "@/lib/db"; import { getLiveCatalog } from "@/lib/catalog";
// Order ke waqt price live API catalog se verify hoti hai; storage mein sirf
// order ka zaroori snapshot (name/qty/price/source) jata hai, products nahi.
export async function POST(req:Request){ const b=await req.json(); const db=readDB();
 const catalog=await getLiveCatalog();
 const items=(b.items||[]).map((i:any)=>{const p=catalog.products.find(x=>x.id===i.id&&x.active&&x.priceCents>0);
   return p?{id:p.id,name:p.name,qty:Math.max(1,i.qty|0),priceCents:p.priceCents,source:p.source,externalId:p.externalId}:null}).filter(Boolean);
 if(!items.length||!b.name||!b.phone||!b.address) return NextResponse.json({error:"Missing order details"},{status:400});
 let total=items.reduce((s:number,i:any)=>s+i.priceCents*i.qty,0);
 const coupon=db.coupons.find(c=>c.active&&c.code===(b.coupon||"").toUpperCase()); if(coupon) total=Math.round(total*(1-coupon.percent/100));
 const order={id:"MS"+Date.now().toString(36).toUpperCase(),items,totalCents:total,payment:b.payment==="bank"?"bank":"cod",status:"pending",name:b.name,phone:b.phone,address:b.address,city:b.city||"",coupon:coupon?.code,createdAt:new Date().toISOString()};
 db.orders.unshift(order as any); writeDB(db); return NextResponse.json({order}); }
