import { NextResponse } from "next/server"; import { readDB } from "@/lib/db";
export async function GET(req:Request){ const id=new URL(req.url).searchParams.get("id")||""; const o=readDB().orders.find(x=>x.id===id.trim().toUpperCase()); return o?NextResponse.json({order:o}):NextResponse.json({error:"Order not found"},{status:404}); }
