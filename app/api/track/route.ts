import { NextResponse } from "next/server"; import { readDB } from "@/lib/db";
// Tracking sirf status/items/total deta hai — customer ka name/phone/address
// kabhi public response mein nahi (PII leak fix).
export async function GET(req:Request){
  const id=(new URL(req.url).searchParams.get("id")||"").trim().toUpperCase().slice(0,40);
  const o=readDB().orders.find(x=>x.id===id);
  if(!o) return NextResponse.json({error:"Order not found"},{status:404});
  return NextResponse.json({order:{id:o.id,items:o.items.map(i=>({name:i.name,qty:i.qty,priceCents:i.priceCents})),
    totalCents:o.totalCents,payment:o.payment,status:o.status,createdAt:o.createdAt}});
}
