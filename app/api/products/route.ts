import { NextResponse } from "next/server";
import { publicProduct } from "@/lib/db";
import { searchLiveCatalog, getLiveProduct } from "@/lib/catalog";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { edgeCachedJson } from "@/lib/edge-cache";

// Products storage se nahi: sirf AliExpress live search/pagination se (111M+ scale) server-side live search/pagination se —
// sirf manga gaya page API se aata hai. Public response mein cost/source nahi.
const SORTS=new Set(["featured","trending","deals","discount","price-asc","price-desc","rating","new"]);
export async function GET(req:Request){
  if(!rateLimit(`products:${clientIp(req)}`,240,60_000))
    return NextResponse.json({error:"Too many requests"},{status:429});
  const u=new URL(req.url);
  const id=(u.searchParams.get("id")||"").slice(0,120);
  if(id){
    const {product,related,moreToLove}=await getLiveProduct(id);
    if(!product) return NextResponse.json({error:"Product not found"},{status:404});
    return NextResponse.json({product:publicProduct(product),related:related.map(publicProduct),moreToLove:(moreToLove||[]).map(publicProduct),live:true,storageProducts:0},{headers:{"Cache-Control":"no-store"}});
  }
  // List/search/category/feed edge cache se: pehli call supplier, baad foran.
  // Detail (id) upar no-store hai; admin/checkout/order yahan aate hi nahi.
  return edgeCachedJson(req,{},async()=>{
  const result=await searchLiveCatalog({
    q:(u.searchParams.get("q")||"").slice(0,200),
    category:(u.searchParams.get("category")||"").slice(0,120),
    categoryId:(u.searchParams.get("categoryId")||"").replace(/[^0-9]/g,"").slice(0,20),
    sort:SORTS.has(u.searchParams.get("sort")||"")?u.searchParams.get("sort")!:"featured",
    minRating:Math.min(5,Math.max(0,Number(u.searchParams.get("minRating")||0)||0)),
    maxPrice:Math.max(0,Number(u.searchParams.get("maxPrice")||0)||0),
    minPrice:Math.max(0,Number(u.searchParams.get("minPrice")||0)||0),
    minDiscount:Math.min(95,Math.max(0,Number(u.searchParams.get("minDiscount")||0)||0)),
    limit:Number(u.searchParams.get("limit")||48)||48,
    offset:Number(u.searchParams.get("offset")||0)||0,
  });
  // List payload halka: description (=naam ki copy), sku, stock, sources
  // detail admin ke liye hain, card ko nahi chahiye — slow net par farq padta hai.
  const {sources:_s,...slimResult}=result as any;
  return {cacheable:result.products.length>0,body:{...slimResult,
    products:result.products.map(p=>{ const {description,stock,sku,active,...rest}=publicProduct(p) as any; return rest; }),
    live:true,storageProducts:0}};
  });
}
