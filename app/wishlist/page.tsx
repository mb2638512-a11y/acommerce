"use client"; import { Suspense, useEffect, useState } from "react";
import Link from "next/link"; import { useSearchParams } from "next/navigation";
import { Heart, Share2, Check, BellRing, Trash2 } from "lucide-react";
import { useStore } from "@/components/store"; import { money, thumb } from "@/lib/utils";
import { Button } from "@/components/ui/button";

// Wishlist: price snapshot se price-drop badge (asal qeemat dobara check),
// move to cart, share link (ids URL mein encode, koi account nahi).
function WishlistInner(){
 const {wish,wishItems=[],toggleWish,add,toast}=useStore();
 const params=useSearchParams();
 const sharedIds=(params.get("items")||"").split(",").filter(Boolean).slice(0,24);
 const [list,setList]=useState<any[]>([]);
 const [shared,setShared]=useState(false);
 const ids=sharedIds.length?sharedIds:wish;
 useEffect(()=>{ let live=true;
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
   if(live) setList(out);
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
 return <div className="mt-6">
  <div className="flex items-center gap-3 flex-wrap">
   <h1 className="text-xl font-black flex items-center gap-2">
    <Heart size={20} className="text-pink-600"/>{sharedIds.length?"Shared wishlist":"Wishlist"}</h1>
   {!sharedIds.length&&wish.length>0&&
    <Button variant="outline" size="sm" className="ml-auto" onClick={share}>
     {shared?<Check size={15}/>:<Share2 size={15}/>}Share wishlist</Button>}
  </div>
  {list.length===0
   ?<p className="mt-4 text-zinc-500">Nothing saved yet. <Link className="underline" href="/">Browse products</Link></p>
   :<div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
    {list.map(p=>{ const dropped=p.savedPriceCents&&p.priceCents<p.savedPriceCents;
     return <div key={p.id} className="bg-white rounded-2xl border overflow-hidden">
      <Link href={`/product/${p.id}`} className="relative block">
       <img src={thumb(p.imageUrl,480)} alt={p.name} loading="lazy" decoding="async" className="aspect-square w-full object-cover"/>
       {dropped&&<span className="absolute top-2 left-2 bg-emerald-600 text-white text-[10px] font-black rounded-md px-1.5 py-0.5 inline-flex items-center gap-1">
        <BellRing size={11}/>Price dropped</span>}
      </Link>
      <div className="p-3">
       <p className="text-sm font-semibold line-clamp-2">{p.name}</p>
       <p className="font-black mt-1">{money(p.priceCents)}
        {dropped&&<s className="ml-1.5 text-xs text-zinc-400 font-normal">{money(p.savedPriceCents)}</s>}</p>
       <Button size="sm" className="mt-2 w-full" onClick={()=>add(p,1,true)}>Move to cart</Button>
       {!sharedIds.length&&<button onClick={()=>toggleWish(p.id)}
        className="mt-2 w-full text-xs font-bold text-zinc-500 inline-flex items-center justify-center gap-1">
        <Trash2 size={13}/>Remove</button>}
      </div></div>; })}
   </div>}
 </div>;
}
export default function Wishlist(){ return <Suspense><WishlistInner/></Suspense>; }
