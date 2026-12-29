import { NextResponse } from "next/server";
import { getAliCategories } from "@/lib/catalog";
// Saari AliExpress categories gehra sync (top + subcategories) live API se.
// Count asal fetched count hai, koi fake target nahi. Storage mein nahi.
// Search + pagination: UI sirf manga gaya page lata hai.
export async function GET(req:Request){
  const u=new URL(req.url);
  const q=(u.searchParams.get("q")||"").slice(0,100).toLowerCase();
  const limit=Math.min(Math.max(Number(u.searchParams.get("limit")||100)||100,1),200);
  const offset=Math.max(Number(u.searchParams.get("offset")||0)||0,0);
  const parent=u.searchParams.get("parent")||"";
  const {categories,total,connected,error,deep,syncing,topTotal}=await getAliCategories(8000);
  // parent=0 sirf top categories, parent=<id> uski subcategories.
  const scoped=parent?categories.filter(c=>String(c.parentId||"0")===parent):categories;
  const filtered=q?scoped.filter(c=>c.name.toLowerCase().includes(q)):scoped;
  return NextResponse.json({categories:filtered.slice(offset,offset+limit),
    total:filtered.length,allCategories:total,deep:!!deep,syncing:!!syncing,topCategories:topTotal||0,
    connected,error,limit,offset,hasMore:offset+limit<filtered.length,storageCategories:0,autoSyncSeconds:3600},{headers:{"Cache-Control":"no-store"}});
}
