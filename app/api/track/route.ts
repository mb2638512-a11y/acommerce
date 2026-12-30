import { NextResponse } from "next/server"; import { getOrder, updateOrder } from "@/lib/orders";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { getSettings } from "@/lib/settings"; import { supplierTracking } from "@/lib/ds";
// Tracking sirf status/items/total deta hai — customer ka name/phone/address
// kabhi public response mein nahi (PII leak fix).
export async function GET(req:Request){
  const id=(new URL(req.url).searchParams.get("id")||"").trim().toUpperCase().slice(0,40);
  let o=await getOrder(id);
  if(!o) return NextResponse.json({error:"Order not found"},{status:404});
  // Automation: auto tracking sync on ho to customer ke track kholne par
  // supplier se fresh tracking le aao (fail ho to purana status hi dikhega).
  try{
    const settings=await getSettings();
    if(settings.autoTrackingSync && o.supplierOrderId &&
       ["processing","shipped"].includes(o.status)){
      const t=await supplierTracking(o.supplierOrderId);
      if(t.trackingNumber||t.status){
        await updateOrder(o.id,{trackingNumber:t.trackingNumber||o.trackingNumber,
          trackingStatus:t.status||o.trackingStatus,
          ...(t.trackingNumber&&o.status!=="delivered"?{status:"shipped"}:{})});
        o=await getOrder(id)||o;
      }
    }
  }catch{ /* tracking sync fail = purana data */ }
  return NextResponse.json({order:{id:o.id,items:o.items.map((i:any)=>({id:i.id||null,name:i.name,qty:i.qty,priceCents:i.priceCents,imageUrl:i.imageUrl||null})),
    totalCents:o.totalCents,subtotalCents:o.subtotalCents??null,discountCents:o.discountCents||0,deliveryFeeCents:o.deliveryFeeCents??o.freightCents??null,payment:o.payment,status:o.status,paid:!!o.paidAt,paidAt:o.paidAt||null,country:o.country||"PK",trackingNumber:o.trackingNumber||null,trackingStatus:o.trackingStatus||null,createdAt:o.createdAt}});
}

// Cancel request: sirf pending (unpaid, supplier order nahi) par, order id +
// phone match lazmi. Asal cancel admin karega — yahan sirf admin note lagta hai.
export async function POST(req:Request){
  if(!rateLimit(`cancel:${clientIp(req)}`,10,60_000))
    return NextResponse.json({error:"Too many requests"},{status:429});
  let b:any; try{ b=await req.json(); }catch{ return NextResponse.json({error:"Invalid request"},{status:400}); }
  const id=String(b?.id||"").trim().toUpperCase().slice(0,40);
  const phone=String(b?.phone||"").replace(/[^0-9]/g,"");
  const o=await getOrder(id);
  if(!o||!phone||o.phone.replace(/[^0-9]/g,"")!==phone)
    return NextResponse.json({error:"Order not found. Check your Order ID and phone number."},{status:404});
  if(o.status!=="pending"||o.paidAt||o.supplierOrderId)
    return NextResponse.json({error:"This order can no longer be cancelled online. Please contact us."},{status:400});
  await updateOrder(o.id,{adminNote:"CANCEL REQUESTED by customer — review and cancel/refund if needed"});
  return NextResponse.json({ok:true,message:"Cancel request sent. We will confirm shortly."});
}
