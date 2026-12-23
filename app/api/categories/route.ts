import { NextResponse } from "next/server";
import { getAliCategories } from "@/lib/catalog";
// Saari AliExpress categories (5,900 hisaab se) live API se — storage nahi.
// Search + pagination: UI sirf manga gaya page lata hai.
export async function GET(req:Request){
  const u=new URL(req.url);
  const q=(u.searchParams.get("q")||"").slice(0,100).toLowerCase();
  const limit=Math.min(Math.max(Number(u.searchParams.get("limit")||100)||100,1),200);
  const offset=Math.max(Number(u.searchParams.get("offset")||0)||0,0);
  const {categories,total,connected,error}=await getAliCategories();
  const filtered=q?categories.filter(c=>c.name.toLowerCase().includes(q)):categories;
  return NextResponse.json({categories:filtered.slice(offset,offset+limit),
    total:filtered.length,allCategories:total,categoriesTarget:5900,
    connected,error,limit,offset,hasMore:offset+limit<filtered.length,storageCategories:0,autoSyncSeconds:900},{headers:{"Cache-Control":"no-store"}});
}
