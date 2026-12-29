import { NextResponse } from "next/server";
import { publicProduct, readDB } from "@/lib/db";
import { searchLiveCatalog, getAliCategories } from "@/lib/catalog";
import { rateLimit, clientIp } from "@/lib/ratelimit";

// Homepage sections ek API se: flash sale (asal discount wale), banners
// (asal categories + asal product image/discount), categories, vouchers.
export async function GET(req:Request){
  if(!rateLimit(`home:${clientIp(req)}`,120,60_000))
    return NextResponse.json({error:"Too many requests"},{status:429});
  const [deals,cats]=await Promise.all([
    searchLiveCatalog({sort:"discount",minDiscount:1,limit:24,offset:0}).catch(()=>null),
    getAliCategories(0).catch(()=>null),
  ]);
  const flash=(deals?.products||[]).filter(p=>p.compareAtCents>p.priceCents).slice(0,16);
  const topCats=(cats?.categories||[]).filter(c=>c.parentId==="0"||c.parentId==="").slice(0,16);
  const banners=flash.slice(0,5).map(p=>({
    title:p.category, imageUrl:p.imageUrl, category:p.category,
    discount:Math.round((1-p.priceCents/p.compareAtCents)*100),
  }));
  const coupons=readDB().coupons.filter(c=>c.active&&c.code&&c.percent>0)
    .map(c=>({code:c.code,percent:Math.min(90,c.percent)}));
  return NextResponse.json({
    flash:flash.map(publicProduct), banners,
    categories:topCats.map(c=>({id:c.id,name:c.name})),
    coupons,
  },{headers:{"Cache-Control":"public, max-age=30, s-maxage=120, stale-while-revalidate=600"}});
}
