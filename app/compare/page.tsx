"use client"; import Link from "next/link";
import { Scale, Trash2, ShoppingCart, Heart } from "lucide-react";
import { useStore } from "@/components/store"; import { PageHead } from "@/components/page-head";
import { thumb } from "@/lib/utils"; import { Button } from "@/components/ui/button";
import { discOf } from "@/components/product-card";

// Compare ka alag page: 2-3 products side by side, asal price/rating/sold,
// add to cart, wishlist, remove. Floating compare bar bhi barkarar hai.
export default function Compare(){
 const {compare=[],setCompare,toggleCompare,add,toggleWish,wish=[],fmt=(c:number)=>"$"+(c/100).toFixed(2),countryName="Pakistan"}=useStore()||{};
 const rows:[string,(p:any)=>string][]=[
  ["Price",p=>fmt(p.priceCents)],
  ["Discount",p=>discOf(p)?`-${discOf(p)}%`:"—"],
  ["Rating",p=>p.rating?`${p.rating} ★`:"—"],
  ["Sold",p=>p.soldCount?Number(p.soldCount).toLocaleString():"—"],
  ["Category",p=>p.category||"—"],
  ["Brand",p=>p.brand||"—"],
  ["Delivery",()=>`Free delivery to ${countryName} (included in price)`],
 ];
 return <div className="pb-4">
  <PageHead title="Compare products"
   sub="Tick Compare on any product card to add it here (up to 3)."
   right={compare.length>0?<Button variant="outline" size="sm" className="shrink-0"
     onClick={()=>setCompare?.([])}>Clear all</Button>:undefined}/>
  {compare.length===0
   ?<div className="mt-6 bg-white rounded-3xl border border-violet-50 py-16 text-center px-4">
     <Scale className="mx-auto text-zinc-300" size={48}/>
     <p className="mt-3 font-black text-lg">Nothing to compare yet</p>
     <p className="text-sm text-zinc-500 mt-1">
      Tick the Compare box on product cards and they will line up here.</p>
     <div className="mt-5 flex gap-2 justify-center flex-wrap">
      <Link href="/"><Button>Browse products</Button></Link>
      <Link href="/deals"><Button variant="outline">See today&apos;s deals</Button></Link>
     </div></div>
   :<div className="mt-5 bg-white rounded-3xl border border-violet-50 p-3 sm:p-5 overflow-x-auto">
     <table className="w-full text-sm" style={{minWidth:compare.length>1?520:320}}>
      <thead><tr>
       <th className="text-left p-2 w-24"></th>
       {compare.map((p:any)=><th key={p.id} className="p-2 align-top text-left min-w-[150px]">
        <Link href={`/product/${p.id}`}>
         <img src={thumb(p.imageUrl,350)} alt="" loading="lazy" decoding="async"
          className="w-full max-w-[180px] aspect-square object-cover rounded-2xl bg-zinc-50"/>
         <span className="block mt-2 font-semibold line-clamp-2">{p.name}</span></Link>
        <span className="mt-2 flex gap-1.5 flex-wrap">
         <Button size="sm" onClick={()=>add?.(p,1,true)}>
          <ShoppingCart size={13}/>Add</Button>
         <button aria-label="Wishlist" onClick={()=>toggleWish?.(p.id,p)}
          className="h-8 w-8 grid place-items-center rounded-full border border-violet-100">
          <Heart size={14} className={wish.includes(p.id)?"text-pink-600":"text-zinc-400"}
           fill={wish.includes(p.id)?"currentColor":"none"}/></button>
         <button aria-label="Remove from compare" onClick={()=>toggleCompare?.(p)}
          className="h-8 w-8 grid place-items-center rounded-full border border-violet-100">
          <Trash2 size={14} className="text-zinc-400"/></button>
        </span></th>)}
      </tr></thead>
      <tbody>
       {rows.map(([label,fn])=><tr key={label} className="border-t border-violet-50">
        <td className="p-2 font-bold text-zinc-500">{label}</td>
        {compare.map((p:any)=><td key={p.id} className="p-2 font-semibold">{fn(p)}</td>)}
       </tr>)}
      </tbody>
     </table>
     {compare.length<3&&<p className="mt-4 text-xs text-zinc-500">
      You can add {3-compare.length} more product{3-compare.length>1?"s":""} to compare.</p>}
    </div>}
 </div>;
}
