import { NextResponse } from "next/server"; import { readDB } from "@/lib/db"; import { catalogCacheStatus } from "@/lib/catalog";
// Public health: koi key/account detail nahi, sirf app status.
export async function GET(){ const db=readDB(); const cache=catalogCacheStatus();
 return NextResponse.json({ok:true,app:"museshop",liveProducts:true,storageProducts:0,
  cachedProducts:cache?.products??null,syncedAt:cache?.syncedAt??null,autoSync:cache?.autoSync??null,supplier:"aliexpress-only",categoriesTarget:5900,
  orders:db.orders.length,profitPercent:db.profitPercent}); }
