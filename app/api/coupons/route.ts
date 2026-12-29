import { NextResponse } from "next/server";
import { cleanText } from "@/lib/db";
import { listCoupons } from "@/lib/settings";
export async function POST(req:Request){
  let b:any; try{ b=await req.json(); }catch{ return NextResponse.json({error:"Invalid request"},{status:400}); }
  const c=(await listCoupons()).find(x=>x.active&&x.code===cleanText(b?.code,40).toUpperCase());
  return c?NextResponse.json({percent:c.percent}):NextResponse.json({error:"Invalid coupon"},{status:404});
}
// Public voucher list: sirf active coupons, code + percent. Checkout par
// validation createOrder mein asal hoti hai.
export async function GET(){
  const coupons=(await listCoupons()).filter(c=>c.active&&c.code&&c.percent>0)
    .map(c=>({code:c.code,percent:Math.min(90,c.percent)}));
  return NextResponse.json({coupons},{headers:{"Cache-Control":"no-store"}});
}
