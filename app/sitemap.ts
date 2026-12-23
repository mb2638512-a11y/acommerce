import type { MetadataRoute } from "next"; import { getLiveCatalog } from "@/lib/catalog";
export const dynamic="force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
 const base=process.env.NEXT_PUBLIC_SITE_URL||"https://museshop.omnitrade-agi.workers.dev";
 try{
  const catalog=await getLiveCatalog();
  const sellable=catalog.products.filter(p=>p.active&&p.priceCents>0).slice(0,500);
  return [{url:base,priority:1},{url:`${base}/track`,priority:.5},...sellable.map(p=>({url:`${base}/product/${p.id}`,priority:.8}))];
 }catch{ return [{url:base,priority:1},{url:`${base}/track`,priority:.5}]; }
}
