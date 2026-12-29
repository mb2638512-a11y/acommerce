"use client"; import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, Trash2, Sparkles } from "lucide-react";
import { PageHead } from "@/components/page-head"; import { Button } from "@/components/ui/button";
import { ProductCard, uniqProducts } from "@/components/product-card";

// Recently viewed ka alag page: device ki local history, clear option,
// neeche similar asal products. Server par personal data nahi jata.
export default function Recent(){
 const [viewed,setViewed]=useState<any[]|null>(null);
 const [similar,setSimilar]=useState<any[]>([]);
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
    <div className="mt-5 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
     {viewed.map((p,i)=><ProductCard key={p.id} p={p} i={i}/>)}
    </div>
    {similar.length>0&&<section className="mt-8">
     <h2 className="font-black text-base flex items-center gap-1.5">
      <Sparkles size={17} className="text-violet-600"/>Similar to what you viewed</h2>
     <div className="mt-3 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
      {similar.map((p,i)=><ProductCard key={p.id} p={p} i={i}/>)}
     </div></section>}
   </>}
 </div>;
}
