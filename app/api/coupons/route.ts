import { NextResponse } from "next/server"; import { readDB, cleanText } from "@/lib/db";
export async function POST(req:Request){
  let b:any; try{ b=await req.json(); }catch{ return NextResponse.json({error:"Invalid request"},{status:400}); }
  const c=readDB().coupons.find(x=>x.active&&x.code===cleanText(b?.code,40).toUpperCase());
  return c?NextResponse.json({percent:c.percent}):NextResponse.json({error:"Invalid coupon"},{status:404});
}
