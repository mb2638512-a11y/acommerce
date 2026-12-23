import type { MetadataRoute } from "next"; import { readDB } from "@/lib/db";
export const dynamic="force-dynamic";
export default function sitemap(): MetadataRoute.Sitemap { const base=process.env.NEXT_PUBLIC_SITE_URL||"http://140.245.98.181:3000";
 return [{url:base,priority:1},{url:`${base}/track`,priority:.5},...readDB().products.slice(0,500).map(p=>({url:`${base}/product/${p.id}`,priority:.8}))]; }
