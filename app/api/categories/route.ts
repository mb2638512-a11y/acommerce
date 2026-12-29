import { NextResponse } from "next/server";
import { getAliCategories, debugCategoryModes } from "@/lib/catalog";
// Saari AliExpress categories gehra sync (top + subcategories) live API se.
// Count asal fetched count hai, koi fake target nahi. Storage mein nahi.
// Search + pagination: UI sirf manga gaya page lata hai.
export async function GET(req:Request){
  const u=new URL(req.url);
  const q=(u.searchParams.get("q")||"").slice(0,100).toLowerCase();
  const limit=Math.min(Math.max(Number(u.searchParams.get("limit")||100)||100,1),200);
  const offset=Math.max(Number(u.searchParams.get("offset")||0)||0,0);
  const parent=u.searchParams.get("parent")||"";
  // Pehle page (search/pagination nahi) par jawab se pehle 12 supplier
  // calls ka chhota sync batch await hota hai, 8s budget ke andar — har
  // categories page visit par count/pending asal mein aage barhta hai.
  // Scroll/search calls par batch nahi, taake supplier hammer na ho.
  const debug=u.searchParams.get("debug")==="1";
  const awaitBatchCalls=!debug&&!q&&offset===0?12:0;
  const {categories,total,connected,error,deep,syncing,topTotal,lastSyncAt,complete,pendingExpand,syncDebug}
    =await getAliCategories(8000,{awaitBatchCalls,batchBudgetMs:8000});
  // parent=0 sirf top categories, parent=<id> uski subcategories.
  const ids=new Set(categories.map(c=>c.id));
  const scoped=parent==="0"
    ? categories.filter(c=>!c.parentId||c.parentId==="0"||!ids.has(c.parentId))
    : parent?categories.filter(c=>String(c.parentId||"0")===parent):categories;
  // Token search: "phone case" likhne par naam mein dono words kahin bhi
  // hon to category mile — sirf poora jumla match karna bohat sakht tha.
  const tokens=q.split(/\s+/).filter(Boolean);
  const filtered=q?scoped.filter(c=>{ const n=c.name.toLowerCase();
    return n.includes(q)||tokens.every(t=>n.includes(t)); }):scoped;
  return NextResponse.json({categories:filtered.slice(offset,offset+limit),
    total:filtered.length,allCategories:total,deep:!!deep,syncing:!!syncing,topCategories:topTotal||0,
    connected,error,limit,offset,hasMore:offset+limit<filtered.length,storageCategories:total,lastSyncAt:lastSyncAt||null,complete:!!complete,pendingExpand:pendingExpand||0,autoSyncSeconds:3600,
    syncDebug:syncDebug||null,
    // ?debug=1&id=3 — teeno param modes ka raw count/error (secret kabhi nahi)
    ...(debug?{debug:await debugCategoryModes((u.searchParams.get("id")||"3").slice(0,30)).catch(()=>null)}:{})},{headers:{"Cache-Control":"no-store"}});
}
