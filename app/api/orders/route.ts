import { NextResponse } from "next/server"; import crypto from "crypto";
import { readDB, cleanText, isAdmin } from "@/lib/db"; import { saveOrder, listOrders } from "@/lib/orders"; import { getLiveProduct } from "@/lib/catalog";
// Order ke waqt price live API catalog se verify hoti hai; storage mein sirf
// order ka zaroori snapshot jata hai, products nahi.
export async function POST(req:Request){
  let b:any; try{ b=await req.json(); }catch{ return NextResponse.json({error:"Invalid request"},{status:400}); }
  const name=cleanText(b?.name,120), phone=cleanText(b?.phone,40),
        address=cleanText(b?.address,400), city=cleanText(b?.city,120);
  const country=/^[A-Z]{2}$/.test(String(b?.country||"").toUpperCase())?String(b.country).toUpperCase():"PK";
  const rawItems=Array.isArray(b?.items)?b.items.slice(0,50):[];
  if(!rawItems.length||!name||!phone||!address)
    return NextResponse.json({error:"Missing order details"},{status:400});
  if(b?.payment!=="cod"&&b?.payment!=="bank")
    return NextResponse.json({error:"Please choose a payment method first."},{status:400});
  const items=[];
  for(const i of rawItems){
    const {product:p}=await getLiveProduct(String(i?.id||"").slice(0,120));
    if(!p) continue;
    const qty=Math.min(99,Math.max(1,Number(i?.qty)|0||1));
    items.push({id:p.id,name:p.name,qty,priceCents:p.priceCents,costCents:p.costCents,source:p.source,externalId:p.externalId,skuId:p.skuId,skuAttr:p.skuAttr});
  }
  if(!items.length) return NextResponse.json({error:"No valid products"},{status:400});
  const db=readDB();
  let total=items.reduce((s,i)=>s+i.priceCents*i.qty,0);
  const coupon=db.coupons.find(c=>c.active&&c.code===cleanText(b?.coupon,40).toUpperCase());
  if(coupon) total=Math.round(total*(1-Math.min(90,Math.max(0,coupon.percent))/100));
  // Delivery supplier/platform handle karta hai; customer se alag delivery charge nahi. Total sirf products (coupon ke baad).
  const order={id:"MS"+crypto.randomBytes(6).toString("hex").toUpperCase(),items,totalCents:total,
    payment:b.payment,status:"pending",name,phone,address,city,country,
    coupon:coupon?.code,createdAt:new Date().toISOString()};
  await saveOrder(order as any);
  // Response mein customer PII wapas nahi bhejte.
  const {name:_n,phone:_p,address:_a,items:_i,...rest}=order as any; const safe={...rest,items:items.map(i=>({name:i.name,qty:i.qty,priceCents:i.priceCents}))};
  return NextResponse.json({order:safe});
}

// Admin ke liye orders list (D1/file) — customer PII sirf admin password ke peeche.
export async function GET(req:Request){
  if(!isAdmin(req)) return NextResponse.json({error:"Unauthorized"},{status:401});
  return NextResponse.json({orders:await listOrders()});
}
