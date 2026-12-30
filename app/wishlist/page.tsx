"use client"; import { Suspense, useEffect, useState } from "react";
import Link from "next/link"; import { useSearchParams } from "next/navigation";
import { Heart, Share2, Check, BellRing, Trash2, Sparkles, ShoppingCart } from "lucide-react";
import { useStore } from "@/components/store"; import { thumb } from "@/lib/utils";
import { Button } from "@/components/ui/button"; import { PageHead } from "@/components/page-head";
import { ProductCard, ProductGridSkeleton, uniqProducts } from "@/components/product-card";

// Wishlist advanced: price-drop (asal qeemat dobara check), move to cart,
// share link, remove, similar products asal catalog se.
function WishlistInner(){
 const {wish=[],wishItems=[],toggleWish,add,toast,fmt=(c:number)=>"$"+(c/100).toFixed(2)}=useStore()||{};
 const params=useSearchParams();
 const sharedIds=(params.get("items")||"").split(",").filter(Boolean).slice(0,24);
 const [list,setList]=useState<any[]>([]); const [loading,setLoading]=useState(true);
 const [shared,setShared]=useState(false); const [similar,setSimilar]=useState<any[]>([]);
 const [view,setView]=useState<"all"|"drops">("all");
 const [sortBy,setSortBy]=useState("drops"); const [catFilter,setCatFilter]=useState("");
 const ids=sharedIds.length?sharedIds:wish;
 useEffect(()=>{ let live=true; setLoading(true);
  (async()=>{
   const out:any[]=[];
   for(const id of ids){
     const snap=wishItems.find((w:any)=>w.id===id);
     try{
       const d=await (await fetch(`/api/products?id=${encodeURIComponent(id)}`)).json();
       if(d.product) out.push({...d.product,savedPriceCents:snap?.priceCents});
       else if(snap) out.push({...snap,savedPriceCents:snap.priceCents});
     }catch{ if(snap) out.push({...snap,savedPriceCents:snap.priceCents}); }
   }
   if(live){ setList(out); setLoading(false); }
   // Similar: pehle saved product ki category/naam se asal products,
   // wishlist walay khud dobara nahi.
   const first=out[0];
   if(first&&live){
     const kw=(first.category&&first.category!=="Museshop")
       ?first.category:(first.name||"").split(/\s+/).slice(0,3).join(" ");
     if(kw) try{
       const d=await (await fetch(
         `/api/products?q=${encodeURIComponent(kw)}&limit=16&offset=0`)).json();
       if(live) setSimilar(uniqProducts(d.products||[])
         .filter((p:any)=>!ids.includes(p.id)).slice(0,8));
     }catch{}
   } else if(live) setSimilar([]);
  })();
  return ()=>{live=false;};
 },[ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
 const share=async()=>{
  const url=`${window.location.origin}/wishlist?items=${wish.join(",")}`;
  try{
    if(navigator.share) await navigator.share({title:"My Museshop wishlist",url});
    else{ await navigator.clipboard.writeText(url); setShared(true);
      setTimeout(()=>setShared(false),2000); toast?.("Wishlist link copied"); }
  }catch{}
 };
 const drops=list.filter(p=>p.savedPriceCents&&p.priceCents<p.savedPriceCents);
 const dropSaving=drops.reduce((s,p)=>s+(p.savedPriceCents-p.priceCents),0);
 const wishCats=[...new Set(list.map(p=>p.category)
   .filter((c:any)=>c&&c!=="Museshop"))] as string[];
 const savingOf=(p:any)=>p.savedPriceCents&&p.priceCents<p.savedPriceCents
   ?p.savedPriceCents-p.priceCents:0;
 const addedAtOf=(p:any)=>wishItems.find((w:any)=>w.id===p.id)?.addedAt||"";
 const shown=[...(view==="drops"?drops:list)]
   .filter(p=>!catFilter||p.category===catFilter)
   .sort((a,b)=>sortBy==="saving"?savingOf(b)-savingOf(a)
     :sortBy==="price-asc"?a.priceCents-b.priceCents
     :sortBy==="price-desc"?b.priceCents-a.priceCents
     :sortBy==="recent"?String(addedAtOf(b)).localeCompare(String(addedAtOf(a)))
     // default: price drop pehle (bari bachat upar), phir baaki
     :(savingOf(b)>0?1:0)-(savingOf(a)>0?1:0)||savingOf(b)-savingOf(a));
 const total=list.reduce((s,p)=>s+p.priceCents,0);
 return <div className="pb-4">
  <PageHead title={sharedIds.length?"Shared wishlist":"Wishlist"}
   sub={list.length?`${list.length} saved item${list.length>1?"s":""} · ${fmt(total)} total${drops.length?` · ${drops.length} price drop${drops.length>1?"s":""}`:""}`
                   :"Products you save will appear here with price-drop alerts."}
   right={!sharedIds.length&&wish.length>0
     ?<Button variant="outline" size="sm" className="shrink-0" onClick={share}>
       {shared?<Check size={15}/>:<Share2 size={15}/>}Share</Button>:undefined}/>
  {loading&&list.length===0?<div className="mt-5"><ProductGridSkeleton count={4}/></div>
  :list.length===0
   ?<div className="mt-6 bg-white rounded-3xl border border-violet-50 py-16 text-center px-4">
     <Heart className="mx-auto text-zinc-300" size={48}/>
     <p className="mt-3 font-black text-lg">Nothing saved yet</p>
     <p className="text-sm text-zinc-500 mt-1">
      Tap the heart on any product and we will watch its price for you.</p>
     <div className="mt-5 flex gap-2 justify-center flex-wrap">
      <Link href="/"><Button>Browse products</Button></Link>
      <Link href="/deals"><Button variant="outline">See today&apos;s deals</Button></Link>
     </div></div>
   :<>
    <div className="mt-4 flex gap-2 flex-wrap" role="tablist" aria-label="Wishlist views">
     <button role="tab" aria-selected={view==="all"} onClick={()=>setView("all")}
      className={`rounded-full px-4 h-9 text-sm font-black border ${view==="all"?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`}>
      All saved ({list.length})</button>
     <button role="tab" aria-selected={view==="drops"} onClick={()=>setView("drops")}
      className={`rounded-full px-4 h-9 text-sm font-black border inline-flex items-center gap-1.5 ${view==="drops"?"bg-emerald-600 text-white border-emerald-600":"bg-white border-emerald-200 text-emerald-700"}`}>
      <BellRing size={15}/>Price drops ({drops.length})</button>
     {drops.length>0&&<span className="self-center text-sm font-black text-emerald-700">
      You save {fmt(dropSaving)} on dropped items</span>}
    </div>
    {view==="drops"&&drops.length===0&&<p className="mt-4 bg-white rounded-2xl border border-violet-50 p-5 text-sm text-zinc-500">
     No price drops yet. Prices are rechecked live every time you open this page —
     anything cheaper than when you saved it will appear here with a badge.</p>}
    {list.length>1&&<div className="mt-3 flex gap-2 flex-wrap items-center">
     <label className="text-xs font-black text-zinc-500">Organize
      <select value={sortBy} onChange={e=>setSortBy(e.target.value)}
       className="ml-2 h-9 rounded-full border border-violet-100 bg-white px-3 text-sm font-bold">
       <option value="drops">Price drops first</option>
       <option value="saving">Biggest saving</option>
       <option value="recent">Recently saved</option>
       <option value="price-asc">Price: low to high</option>
       <option value="price-desc">Price: high to low</option>
      </select></label>
     {wishCats.length>1&&<div className="flex gap-1.5 flex-wrap" aria-label="Wishlist categories">
      <button onClick={()=>setCatFilter("")}
       className={`rounded-full px-3 h-8 text-xs font-black border ${!catFilter?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`}>All categories</button>
      {wishCats.map(c=><button key={c} onClick={()=>setCatFilter(catFilter===c?"":c)}
       className={`rounded-full px-3 h-8 text-xs font-black border ${catFilter===c?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`}>{c}</button>)}
     </div>}</div>}
    {shown.length===0&&list.length>0&&<p className="mt-4 bg-white rounded-2xl border border-violet-50 p-5 text-sm text-zinc-500">
     Nothing in this category yet — try All categories.</p>}
    {!sharedIds.length&&list.length>1&&<div className="mt-4 flex justify-end">
     <Button size="sm" onClick={()=>{ list.forEach(p=>add?.(p,1));
       toast?.("All wishlist items added to cart"); }}>
      <ShoppingCart size={15}/>Move all to cart</Button></div>}
    <div className="mt-4 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
     {shown.map(p=>{ const dropped=p.savedPriceCents&&p.priceCents<p.savedPriceCents;
      return <div key={p.id}
       className="bg-white rounded-2xl border border-violet-50 overflow-hidden h-full flex flex-col min-w-0">
       <Link href={`/product/${p.id}`} className="relative block bg-zinc-50">
        <img src={thumb(p.imageUrl,350,70)} alt={p.name} width={350} height={350}
         loading="lazy" decoding="async" className="aspect-square w-full object-cover"/>
        {dropped&&<span className="absolute top-2 left-2 bg-emerald-600 text-white text-[10px] font-black rounded-md px-1.5 py-0.5 inline-flex items-center gap-1">
         <BellRing size={11}/>Price dropped</span>}
       </Link>
       <div className="p-3 flex flex-col flex-1 min-w-0">
        <Link href={`/product/${p.id}`}
         className="text-[13px] font-medium leading-snug line-clamp-2 min-h-[2.35em]">{p.name}</Link>
        <p className="font-black mt-1 text-rose-600">{fmt(p.priceCents)}
         {dropped&&<s className="ml-1.5 text-xs text-zinc-400 font-normal">{fmt(p.savedPriceCents)}</s>}</p>
        {dropped&&<p className="text-[11px] font-bold text-emerald-700">
         You save {fmt(p.savedPriceCents-p.priceCents)} since you saved it</p>}
        <div className="mt-auto pt-2"><Button size="sm" className="w-full"
         onClick={()=>add?.(p,1,true)}>Move to cart</Button></div>
        {!sharedIds.length&&<button onClick={()=>toggleWish?.(p.id)}
         className="mt-2 w-full text-xs font-bold text-zinc-500 inline-flex items-center justify-center gap-1">
         <Trash2 size={13}/>Remove</button>}
       </div></div>; })}
    </div>
    {similar.length>0&&<section className="mt-8">
     <h2 className="font-black text-base flex items-center gap-1.5">
      <Sparkles size={17} className="text-violet-600"/>Similar products you may like</h2>
     <div className="mt-3 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
      {similar.map((p,i)=><ProductCard key={p.id} p={p} i={i}/>)}
     </div></section>}
   </>}
 </div>;
}
export default function Wishlist(){ return <Suspense><WishlistInner/></Suspense>; }
