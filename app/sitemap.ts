import type { MetadataRoute } from "next"; import { getLiveCatalog } from "@/lib/catalog";
export const dynamic="force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
 const base=process.env.NEXT_PUBLIC_SITE_URL||"https://museshop.pages.dev";
 try{
  const catalog=await getLiveCatalog();
  const sellable=catalog.products.filter(p=>p.active&&p.priceCents>0).slice(0,500);
  const now=new Date();
  const cats=[...new Set(sellable.map(p=>p.category).filter(Boolean))].slice(0,60);
  return [{url:base,priority:1,changeFrequency:"daily",lastModified:now},{url:`${base}/deals`,priority:.9,changeFrequency:"daily",lastModified:now},{url:`${base}/free-delivery`,priority:.85,changeFrequency:"daily",lastModified:now},{url:`${base}/categories`,priority:.8,changeFrequency:"weekly"},{url:`${base}/vouchers`,priority:.6},{url:`${base}/track`,priority:.5},{url:`${base}/contact`,priority:.4},{url:`${base}/refund-policy`,priority:.4},{url:`${base}/shipping-policy`,priority:.4},{url:`${base}/terms`,priority:.3},{url:`${base}/privacy-policy`,priority:.3},
   ...cats.map(c=>({url:`${base}/category?name=${encodeURIComponent(c)}`,priority:.7,changeFrequency:"daily" as const,lastModified:now})),
   ...sellable.map(p=>({url:`${base}/product/${p.id}`,priority:.8,changeFrequency:"daily" as const,lastModified:now}))];
 }catch{ return [{url:base,priority:1},{url:`${base}/track`,priority:.5}]; }
}
