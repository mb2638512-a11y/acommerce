"use client"; import Link from "next/link";
import { Star, ShoppingCart, Heart, Scale, Truck } from "lucide-react";
import { Button } from "@/components/ui/button"; import { useStore } from "@/components/store";
import { thumb } from "@/lib/utils";

export const discOf=(p:any)=>p?.compareAtCents>p?.priceCents
 ?Math.round((1-p.priceCents/p.compareAtCents)*100):0;
export const uniqProducts=(list:any[])=>{ const seen=new Set();
 return (list||[]).filter((x:any)=>x&&x.id&&!seen.has(x.id)&&seen.add(x.id)); };

// Shared product card — homepage, deals, wishlist similar sab yahi use karte
// hain taake har page par design/overlap ek jaisa saaf rahe.
export function ProductCard({p,i=0}:{p:any;i?:number}){
 const {add,wish=[],wishItems=[],toggleWish,compare=[],toggleCompare,dataSaver,countryName="Pakistan",fmt=(c:number)=>"$"+(c/100).toFixed(2)}=useStore()||{};
 const d=discOf(p);
 const savedPrice=wishItems.find((w:any)=>w.id===p.id)?.priceCents;
 const dropped=savedPrice&&p.priceCents<savedPrice;
 const inCompare=compare.some((c:any)=>c.id===p.id);
 return <article className="fade-up product-card bg-white border border-violet-100/70 shadow-[0_2px_14px_rgba(76,29,149,.06)] hover:shadow-[0_14px_36px_rgba(76,29,149,.14)] hover:-translate-y-0.5 transition-all duration-300 overflow-hidden h-full flex flex-col min-w-0">
  <Link href={`/product/${p.id}`} className="relative block bg-zinc-50">
   <img src={dataSaver?thumb(p.imageUrl,180,55):thumb(p.imageUrl,300,65)} alt={p.name}
    width={350} height={350} sizes="(max-width:640px) 50vw,(max-width:1024px) 33vw,25vw" loading={i<4?"eager":"lazy"} fetchPriority={i<4?"high":"auto"}
    decoding="async" className="w-full aspect-square object-cover transition-transform duration-500 hover:scale-[1.04]"/>
   {d>0&&<span className="absolute top-2 left-2 bg-rose-600 text-white text-[11px] font-black rounded-md px-1.5 py-0.5">-{d}%</span>}
   {dropped&&<span className="absolute top-2 right-2 bg-emerald-600 text-white text-[10px] font-black rounded-md px-1.5 py-0.5">Price dropped</span>}</Link>
  <div className="p-3 sm:p-3.5 flex flex-col flex-1 min-w-0">
   <Link href={`/product/${p.id}`} className="font-semibold text-[13px] sm:text-sm leading-snug line-clamp-2 min-h-[2.35em]">{p.name}</Link>
   <p className="mt-1 flex items-center gap-1 text-xs text-amber-500 font-bold">
    <Star size={12} fill="currentColor"/>{p.rating||"—"}
    <span className="text-zinc-400 font-normal truncate">{p.soldCount?`· ${Number(p.soldCount).toLocaleString()} sold`:""}</span></p>
   <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
    <span className="text-base sm:text-lg font-black text-rose-600 tabular">{fmt(p.priceCents)}</span>
    {d>0&&<s className="text-[11px] text-zinc-400">{fmt(p.compareAtCents)}</s>}</div>
   {p.freeDelivery
    ?<p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-emerald-600">
      <Truck size={12}/>Free delivery to {countryName}</p>
    :<p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-zinc-400">
      <Truck size={12}/>Delivery fee added at checkout</p>}
   <div className="mt-auto pt-2 flex gap-1.5">
    <Button size="sm" className="flex-1 h-10 text-xs min-w-0" onClick={()=>add?.(p,1,true)}>
     <ShoppingCart size={13}/>Add</Button>
    <button aria-label="Wishlist" onClick={()=>toggleWish?.(p.id,p)}
     aria-pressed={wish.includes(p.id)} className="h-10 w-10 grid place-items-center rounded-full border border-violet-100 shrink-0">
     <Heart size={15} className={wish.includes(p.id)?"text-pink-600":"text-zinc-400"}
      fill={wish.includes(p.id)?"currentColor":"none"}/></button>
   </div>
   <label className="mt-1 flex items-center gap-1.5 min-h-10 text-[11px] font-semibold text-zinc-500 cursor-pointer">
    <input type="checkbox" checked={inCompare} onChange={()=>toggleCompare?.(p)} className="accent-violet-600"/>
    <Scale size={12}/>Compare</label>
  </div></article>;
}

export function ProductGridSkeleton({count=8}:{count?:number}){
 return <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5" aria-label="Loading products">
  {Array.from({length:count}).map((_,i)=><div key={i}
   className="bg-white rounded-[1.25rem] border border-violet-100/70 overflow-hidden skeleton-card">
   <div className="aspect-square bg-zinc-100"/>
   <div className="p-3 space-y-2"><div className="h-3 w-full bg-zinc-100 rounded"/>
   <div className="h-3 w-2/3 bg-zinc-100 rounded"/>
   <div className="h-8 w-full bg-zinc-100 rounded-full"/></div></div>)}
 </div>;
}
