import { NextResponse } from "next/server"; import { readDB } from "@/lib/db";
export async function POST(req:Request){ const {code}=await req.json(); const c=readDB().coupons.find(x=>x.active&&x.code===String(code||"").toUpperCase()); return c?NextResponse.json({percent:c.percent}):NextResponse.json({error:"Invalid coupon"},{status:404}); }
