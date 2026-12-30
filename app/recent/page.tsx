"use client"; import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, Trash2, Sparkles, X } from "lucide-react";
import { PageHead } from "@/components/page-head"; import { Button } from "@/components/ui/button";
import { ProductCard, uniqProducts } from "@/components/product-card";

// Recently viewed ka alag page: device ki local history, clear option,
// neeche similar asal products. Server par personal data nahi jata.
export default function Recent(){
 const [viewed,setViewed]=useState<any[]|null>(null);
 const [similar,setSimilar]=useState<any[]>([]); const [sortBy,setSortBy]=useState("recent");
 useEffect(()=>{ let list:any[]=[];
  try{ list=uniqProducts(JSON.parse(localStorage.getItem("ms-recent-viewed")||"[]")); }
  catch{}
  setViewed(list);
  // Purani saved qeemat nahi: asal qeemat dobara la kar detail wali
  // hi dikhao, local history bhi update (rate audit 2026-12-30).
  if(list.length) Promise.all(list.map((v:any)=>
    fetch(`/api/products?id=${encodeURIComponent(v.id)}`).then(r=>r.json())
      .then(d=>d.product?{...v,priceCents:d.product.priceCents,
        compareAtCents:d.product.compareAtCents}:v).catch(()=>v)))
    .then(fresh=>{ setViewed(fresh);
      try{localStorage.setItem("ms-recent-viewed",JSON.stringify(fresh));}catch{} });
  const first=list[0]; if(!first) return;
  const kw=(first.category&&first.category!=="Museshop")
    ?first.category:(first.name||"").split(/\s+/).slice(0,3).join(" ");
  if(!kw) return; let live=true;
  fetch(`/api/products?q=${encodeURIComponent(kw)}&limit=16&offset=0`)
   .then(r=>r.json()).then(d=>{ if(live) setSimilar(
     uniqProducts(d.products||[])
      .filter((p:any)=>!list.some((v:any)=>v.id===p.id)).slice(0,8)); })
   .catch(()=>{});
  return ()=>{live=false;};
 },[]);
 const clear=()=>{ try{localStorage.removeItem("ms-recent-viewed");}catch{}
  setViewed([]); setSimilar([]); };
 const removeOne=(id:string)=>{ const next=(viewed||[]).filter((v:any)=>v.id!==id);
  setViewed(next);
  try{localStorage.setItem("ms-recent-viewed",JSON.stringify(next));}catch{} };
 const dayLabel=(iso?:string)=>{ if(!iso) return "Earlier";
  const d=new Date(iso), now=new Date();
  const day=(x:Date)=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();
  const diff=Math.round((day(now)-day(d))/86_400_000);
  return diff<=0?"Today":diff===1?"Yesterday":"Earlier"; };
 const sorted=[...(viewed||[])].sort((a:any,b:any)=>
  sortBy==="price-asc"?a.priceCents-b.priceCents
  :sortBy==="price-desc"?b.priceCents-a.priceCents
  :sortBy==="rating"?(b.rating||0)-(a.rating||0)
  :String(b.viewedAt||"").localeCompare(String(a.viewedAt||"")));
 const groups=["Today","Yesterday","Earlier"]
  .map(label=>({label,items:sorted.filter((v:any)=>dayLabel(v.viewedAt)===label)}))
  .filter(g=>g.items.length>0);
 return <div className="pb-4">
  <PageHead title="Recently viewed"
   sub="Saved only on this device — clear it any time."
   right={viewed&&viewed.length>0?<Button variant="outline" size="sm"
     className="shrink-0" onClick={clear}><Trash2 size={15}/>Clear</Button>:undefined}/>
  {viewed===null
   ?<div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3" aria-label="Loading">
     {Array.from({length:4}).map((_,i)=><div key={i}
      className="aspect-[3/4] rounded-2xl bg-white border border-violet-50 animate-pulse"/>)}</div>
   :viewed.length===0
   ?<div className="mt-6 bg-white rounded-3xl border border-violet-50 py-16 text-center px-4">
     <Clock className="mx-auto text-zinc-300" size={48}/>
     <p className="mt-3 font-black text-lg">Nothing viewed yet</p>
     <p className="text-sm text-zinc-500 mt-1">
      Products you open will appear here so you can find them again fast.</p>
     <div className="mt-5 flex gap-2 justify-center flex-wrap">
      <Link href="/"><Button>Browse products</Button></Link>
      <Link href="/deals"><Button variant="outline">See today&apos;s deals</Button></Link>
     </div></div>
   :<>
    {viewed.length>1&&<label className="mt-4 flex items-center gap-2 text-xs font-black text-zinc-500">Sort
     <select value={sortBy} onChange={e=>setSortBy(e.target.value)}
      className="h-9 rounded-full border border-violet-100 bg-white px-3 text-sm font-bold">
      <option value="recent">Recently viewed</option>
      <option value="price-asc">Price: low to high</option>
      <option value="price-desc">Price: high to low</option>
      <option value="rating">Top rated</option>
     </select></label>}
    {(sortBy==="recent"?groups:[{label:"",items:sorted}]).map(g=><section key={g.label||"all"} className="mt-5">
     {g.label&&<h2 className="font-black text-sm text-zinc-500">{g.label}</h2>}
     <div className="mt-2 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
      {g.items.map((p:any,i:number)=><div key={p.id} className="relative">
       <ProductCard p={p} i={i}/>
       <button aria-label="Remove from recently viewed" onClick={()=>removeOne(p.id)}
        className="absolute top-2 right-2 z-10 h-8 w-8 grid place-items-center rounded-full bg-white/90 shadow text-zinc-500">
        <X size={15}/></button>
      </div>)}
     </div></section>)}
    {similar.length>0&&<section className="mt-8">
     <h2 className="font-black text-base flex items-center gap-1.5">
      <Sparkles size={17} className="text-violet-600"/>Similar to what you viewed</h2>
     <div className="mt-3 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
      {similar.map((p,i)=><ProductCard key={p.id} p={p} i={i}/>)}
     </div></section>}
   </>}
 </div>;
}
