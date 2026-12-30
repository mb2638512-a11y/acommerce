import { NextResponse } from "next/server";
import { listReviews, addReview, markHelpful, reviewSummary } from "@/lib/reviews";
import { rateLimit, clientIp } from "@/lib/ratelimit";
// Asal likhe reviews + summary (distribution/average sirf Museshop
// reviews se, supplier rating alag dikhta hai — mila kar jhoot nahi).
export async function GET(req:Request){
  const pid=(new URL(req.url).searchParams.get("productId")||"").slice(0,120);
  const reviews=pid?await listReviews(pid).catch(()=>[]):[];
  return NextResponse.json({reviews,summary:reviewSummary(reviews)});
}
export async function POST(req:Request){
  if(!rateLimit(`reviews:${clientIp(req)}`,5,10*60_000))
    return NextResponse.json({error:"Too many reviews. Please wait a few minutes."},{status:429});
  let b:any; try{ b=await req.json(); }catch{ return NextResponse.json({error:"Invalid request"},{status:400}); }
  const review=await addReview(b).catch(()=>null);
  if(!review) return NextResponse.json(
    {error:"Please write a short review without links."},{status:400});
  return NextResponse.json({review});
}
export async function PUT(req:Request){
  if(!rateLimit(`review-helpful:${clientIp(req)}`,30,10*60_000))
    return NextResponse.json({error:"Too many votes"},{status:429});
  let b:any; try{ b=await req.json(); }catch{ return NextResponse.json({error:"Invalid request"},{status:400}); }
  const ok=await markHelpful(b?.id).catch(()=>false);
  return NextResponse.json({ok},{status:ok?200:404});
}
