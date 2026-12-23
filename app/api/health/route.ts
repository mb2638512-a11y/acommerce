import { NextResponse } from "next/server"; import { readDB, readKeys } from "@/lib/db";
export async function GET(){ const db=readDB(); const keys=readKeys();
 return NextResponse.json({ok:true,app:"museshop",products:db.products.length,categories:db.categories.length,orders:db.orders.length,
 suppliers:["printful","printify","cj","aliexpress"].map(s=>({name:s,keySaved:!!(keys[s]?.apiKey||keys[s]?.appKey)}))}); }
