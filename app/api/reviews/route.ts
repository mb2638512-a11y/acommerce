import { NextResponse } from "next/server"; import { readDB, writeDB, cleanText } from "@/lib/db";
export async function GET(req:Request){ const pid=(new URL(req.url).searchParams.get("productId")||"").slice(0,120);
  return NextResponse.json({reviews:readDB().reviews.filter(r=>r.productId===pid).slice(0,100)}); }
export async function POST(req:Request){
  let b:any; try{ b=await req.json(); }catch{ return NextResponse.json({error:"Invalid request"},{status:400}); }
  const productId=cleanText(b?.productId,120), text=cleanText(b?.text,500);
  if(!productId||!text) return NextResponse.json({error:"Missing review"},{status:400});
  const db=readDB();
  const r={productId,name:cleanText(b?.name,80)||"Customer",
    stars:Math.min(5,Math.max(1,Number(b?.stars)|0||5)),text,createdAt:new Date().toISOString()};
  db.reviews.unshift(r); writeDB(db); return NextResponse.json({review:r});
}
