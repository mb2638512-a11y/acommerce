import { NextResponse } from "next/server"; import { getOrder, updateOrder } from "@/lib/orders";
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
  return NextResponse.json({order:{id:o.id,items:o.items.map(i=>({name:i.name,qty:i.qty,priceCents:i.priceCents})),
    totalCents:o.totalCents,payment:o.payment,status:o.status,paid:!!o.paidAt,paidAt:o.paidAt||null,country:o.country||"PK",trackingNumber:o.trackingNumber||null,trackingStatus:o.trackingStatus||null,createdAt:o.createdAt}});
}
