import { NextResponse } from "next/server";
import { publicProduct } from "@/lib/db";
import { getLiveCatalog, getLiveProduct, catalogStats } from "@/lib/catalog";

// Products storage se nahi, APIs se live aate hain (RAM cache only).
export async function GET(req:Request){
  const u=new URL(req.url);
  const id=u.searchParams.get("id")||"";
  if(id){
    const {product,related}=await getLiveProduct(id);
    if(!product) return NextResponse.json({error:"Product not found"},{status:404});
    return NextResponse.json({product:publicProduct(product),related:related.map(publicProduct),live:true,storageProducts:0});
  }
  const q=(u.searchParams.get("q")||"").toLowerCase(); const cat=u.searchParams.get("category")||"";
  const sort=u.searchParams.get("sort")||"featured"; const max=Number(u.searchParams.get("maxPrice")||0);
  const limit=Math.min(Math.max(Number(u.searchParams.get("limit")||48),1),200);
  const offset=Math.max(Number(u.searchParams.get("offset")||0),0);
  const catalog=await getLiveCatalog(); const stats=catalogStats(catalog);
  let list=catalog.products.filter(p=>p.active&&p.priceCents>0&&(!q||p.name.toLowerCase().includes(q)||p.category.toLowerCase().includes(q)||p.description.toLowerCase().includes(q))&&(!cat||p.category===cat)&&(!max||p.priceCents<=max*100));
  if(sort==="price-asc")list=[...list].sort((a,b)=>a.priceCents-b.priceCents);
  if(sort==="price-desc")list=[...list].sort((a,b)=>b.priceCents-a.priceCents);
  if(sort==="rating")list=[...list].sort((a,b)=>b.rating-a.rating);
  return NextResponse.json({products:list.slice(offset,offset+limit).map(publicProduct),
    categories:stats.categories,allCategories:stats.allCategories,total:list.length,limit,offset,
    live:true,storageProducts:0,catalogTotal:stats.total,sellable:stats.sellable,unpriced:stats.unpriced,
    profitPercent:catalog.profitPercent,syncedAt:catalog.syncedAt,fromCache:catalog.fromCache,sources:catalog.sources});
}
