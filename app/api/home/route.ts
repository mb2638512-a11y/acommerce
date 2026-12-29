import { NextResponse } from "next/server";
import { publicProduct, readDB } from "@/lib/db";
import { searchLiveCatalog, getAliCategories } from "@/lib/catalog";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { edgeCachedJson } from "@/lib/edge-cache";

// Homepage sections ek API se: flash sale (asal discount wale), banners
// (asal categories + asal product image/discount), categories, vouchers.
// Slow net: cache-first — purana jawab foran, fresh peeche refresh.
// Sirf bilkul pehli (cold) call supplier ka intezar karti hai.
let homeCache:{at:number;data:any}|null=null;
let homeInflight:Promise<any>|null=null;
async function buildHome(){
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
  return {
    // Card ko sirf ye fields chahiye — description/sku/stock bojh nahi.
    flash:flash.map(p=>{ const {description,stock,sku,active,...rest}=publicProduct(p) as any; return rest; }),
    banners,
    categories:topCats.map(c=>({id:c.id,name:c.name})),
    coupons,
  };
}
function refreshHome(){
  if(!homeInflight){
    homeInflight=buildHome()
      .then(data=>{ if(data.flash.length||!homeCache) homeCache={at:Date.now(),data}; return data; })
      .catch(()=>homeCache?.data)
      .finally(()=>{ homeInflight=null; });
  }
  return homeInflight;
}
export async function GET(req:Request){
  if(!rateLimit(`home:${clientIp(req)}`,120,60_000))
    return NextResponse.json({error:"Too many requests"},{status:429});
  // Edge cache pehle; uske peeche in-memory cache fallback (local dev).
  return edgeCachedJson(req,{},async()=>{
    if(homeCache){
      if(Date.now()-homeCache.at>60_000) refreshHome(); // peeche, intezar nahi
      return {body:homeCache.data,cacheable:!!homeCache.data.flash?.length};
    }
    const data=await refreshHome();
    const body=data||{flash:[],banners:[],categories:[],coupons:[]};
    return {body,cacheable:!!body.flash?.length};
  });
}
