import { NextResponse } from "next/server";
import { publicProduct } from "@/lib/db";
import { getLiveProduct } from "@/lib/catalog";
import { produceProductsList } from "@/lib/feeds";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { d1CachedJson } from "@/lib/d1-cache";
import { countryFromRequest } from "@/lib/countries";
import { localeMeta } from "@/lib/feeds";
import { logSearch } from "@/lib/search-log";

// Products storage se nahi: sirf AliExpress live search/pagination se (111M+ scale) server-side live search/pagination se —
// sirf manga gaya page API se aata hai. Public response mein cost/source nahi.
const SORTS=new Set(["featured","trending","deals","discount","price-asc","price-desc","rating","new"]);
export async function GET(req:Request){
  if(!rateLimit(`products:${clientIp(req)}`,240,60_000))
    return NextResponse.json({error:"Too many requests"},{status:429});
  const u=new URL(req.url);
  const id=(u.searchParams.get("id")||"").slice(0,120);
  if(id){
    const country=countryFromRequest(req);
    const {product,related,moreToLove}=await getLiveProduct(id,country);
    if(!product) return NextResponse.json({error:"Product not found"},{status:404});
    return NextResponse.json({product:publicProduct(product),related:related.map(publicProduct),moreToLove:(moreToLove||[]).map(publicProduct),live:true,storageProducts:0,locale:await localeMeta(country)},{headers:{"Cache-Control":"no-store"}});
  }
  // Asal user search ginna (top searches ke liye): sirf search page log=1
  // bhejta hai, autocomplete/feed ki calls nahi ginti. Sirf keyword, koi
  // personal data nahi. Jawab rokay baghair peeche chalta hai.
  if(u.searchParams.get("log")==="1" && !(Number(u.searchParams.get("offset")||0)>0))
    logSearch(u.searchParams.get("q")||"").catch(()=>{});
  // List/search/category/feed D1 shared cache se: pehli call supplier, baad foran.
  // Detail (id) upar no-store hai; admin/checkout/order yahan aate hi nahi.
  return d1CachedJson(req,()=>produceProductsList({
    q:(u.searchParams.get("q")||"").slice(0,200),
    category:(u.searchParams.get("category")||"").slice(0,120),
    categoryId:(u.searchParams.get("categoryId")||"").replace(/[^0-9]/g,"").slice(0,20),
    sort:SORTS.has(u.searchParams.get("sort")||"")?u.searchParams.get("sort")!:"featured",
    minRating:Math.min(5,Math.max(0,Number(u.searchParams.get("minRating")||0)||0)),
    maxPrice:Math.max(0,Number(u.searchParams.get("maxPrice")||0)||0),
    minPrice:Math.max(0,Number(u.searchParams.get("minPrice")||0)||0),
    minDiscount:Math.min(95,Math.max(0,Number(u.searchParams.get("minDiscount")||0)||0)),
    maxDiscount:Math.min(95,Math.max(0,Number(u.searchParams.get("maxDiscount")||0)||0)),
    limit:Number(u.searchParams.get("limit")||48)||48,
    offset:Number(u.searchParams.get("offset")||0)||0,
    country:countryFromRequest(req),
    freeDelivery:u.searchParams.get("free")==="1",
  }));

}
