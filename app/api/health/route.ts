import { NextResponse } from "next/server"; import { readDB, readKeys } from "@/lib/db"; import { catalogCacheStatus } from "@/lib/catalog";
// Health storage ko halka rakhta hai: products count sirf RAM cache se,
// warna live catalog /api/products par sync hota hai. Storage products = 0.
export async function GET(){ const db=readDB(); const keys=readKeys(); const cache=catalogCacheStatus();
 return NextResponse.json({ok:true,app:"museshop",liveProducts:true,storageProducts:0,
  cachedProducts:cache?.products??null,syncedAt:cache?.syncedAt??null,
  orders:db.orders.length,profitPercent:db.profitPercent,
  suppliers:["printful","printify","cj","aliexpress"].map(s=>({name:s,keySaved:!!(keys[s]?.apiKey||keys[s]?.appKey)}))}); }
