import { NextResponse } from "next/server"; import { getOrder } from "@/lib/orders";
// Tracking sirf status/items/total deta hai — customer ka name/phone/address
// kabhi public response mein nahi (PII leak fix).
export async function GET(req:Request){
  const id=(new URL(req.url).searchParams.get("id")||"").trim().toUpperCase().slice(0,40);
  const o=await getOrder(id);
  if(!o) return NextResponse.json({error:"Order not found"},{status:404});
  return NextResponse.json({order:{id:o.id,items:o.items.map(i=>({name:i.name,qty:i.qty,priceCents:i.priceCents})),
    totalCents:o.totalCents,payment:o.payment,status:o.status,paid:!!o.paidAt,paidAt:o.paidAt||null,country:o.country||"PK",trackingNumber:o.trackingNumber||null,trackingStatus:o.trackingStatus||null,createdAt:o.createdAt}});
}
