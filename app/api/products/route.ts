import { NextResponse } from "next/server"; import { readDB, publicProduct } from "@/lib/db";
export async function GET(req:Request){ const u=new URL(req.url); const q=(u.searchParams.get("q")||"").toLowerCase(); const cat=u.searchParams.get("category")||""; const sort=u.searchParams.get("sort")||"featured"; const max=Number(u.searchParams.get("maxPrice")||0); const db=readDB();
 let list=db.products.filter(p=>p.active&&(!q||p.name.toLowerCase().includes(q)||p.category.includes(q))&&(!cat||p.category===cat)&&(!max||p.priceCents<=max*100));
 if(sort==="price-asc")list.sort((a,b)=>a.priceCents-b.priceCents); if(sort==="price-desc")list.sort((a,b)=>b.priceCents-a.priceCents); if(sort==="rating")list.sort((a,b)=>b.rating-a.rating);
 return NextResponse.json({products:list.map(publicProduct),categories:[...new Set(db.products.map(p=>p.category))],allCategories:db.categories.length,total:list.length}); }
