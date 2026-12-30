"use client"; import { Suspense, useEffect, useState } from "react";
import Link from "next/link"; import { useSearchParams } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import { PageHead } from "@/components/page-head"; import { Button } from "@/components/ui/button";
import { useProductFeed, FeedGrid } from "@/components/product-feed";

// Category products ka alag page: sort, subcategories chips, infinite auto-load.
function CategoryInner(){
 const params=useSearchParams();
 const name=params.get("name")||""; const id=params.get("id")||"";
 const [sort,setSort]=useState("featured");
 const [subs,setSubs]=useState<any[]>([]);
 useEffect(()=>{ if(!id) return; let live=true;
  fetch(`/api/categories?parent=${encodeURIComponent(id)}&limit=60`)
   .then(r=>r.json()).then(d=>{ if(live) setSubs(d.categories||[]); })
   .catch(()=>{});
  return ()=>{live=false;}; },[id]);
 const feed=useProductFeed((offset,limit)=>
  `/api/products?category=${encodeURIComponent(name)}&categoryId=${encodeURIComponent(id)}&sort=${sort}&limit=${limit}&offset=${offset}`,
  [name,id,sort]);
 const chip=(active:boolean)=>`shrink-0 rounded-full px-4 h-9 text-sm font-black border ${
   active?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`;
 return <div className="pb-4">
  <PageHead title={name||"Category"}
   sub="Live products in this category, delivery fee shown at checkout."
   right={<Link href="/categories" className="shrink-0">
     <Button variant="outline" size="sm"><LayoutGrid size={15}/>All categories</Button></Link>}/>
  {subs.length>0&&<div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar"
    aria-label="Subcategories">
   {subs.map((s:any)=><Link key={s.id}
     href={`/category?name=${encodeURIComponent(s.name)}&id=${encodeURIComponent(s.id)}`}
     className="shrink-0 rounded-full border border-violet-100 bg-white px-4 h-9 inline-flex items-center text-sm font-bold">
     {s.name}</Link>)}
  </div>}
  <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar" aria-label="Sort products">
   {[["featured","Best Match"],["trending","Top Sales"],["new","New Arrival"],
     ["price-asc","Price: Low"],["price-desc","Price: High"],["rating","Top Rated"],
     ["discount","Biggest Discount"]].map(([v,label])=>
    <button key={v} onClick={()=>setSort(v)} className={chip(sort===v)}>{label}</button>)}
  </div>
  <div className="mt-4">
   <FeedGrid feed={feed} emptyTitle="No products in this category yet"
    emptyText="Products sync live — this category may fill in shortly. Try another category meanwhile."
    emptyAction={<>
      <Link href="/categories"><Button>Browse all categories</Button></Link>
      <Link href="/deals"><Button variant="outline">See today&apos;s deals</Button></Link>
    </>}
    endText="You have seen everything in this category."/>
  </div>
 </div>;
}
export default function CategoryPage(){ return <Suspense><CategoryInner/></Suspense>; }
