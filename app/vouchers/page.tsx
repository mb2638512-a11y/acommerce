"use client"; import { useEffect, useState } from "react";
import Link from "next/link";
import { TicketPercent, Check, Zap, ShoppingBag } from "lucide-react";
import { PageHead } from "@/components/page-head"; import { Button } from "@/components/ui/button";

// Vouchers/Coupons ka alag page: sirf asal active coupons, collect par code
// checkout ke liye save, istemal ka tareeqa saaf. Coupon na ho to fake nahi.
export default function Vouchers(){
 const [coupons,setCoupons]=useState<any[]|null>(null);
 const [collected,setCollected]=useState("");
 useEffect(()=>{ fetch("/api/coupons").then(r=>r.json())
   .then(d=>setCoupons(d.coupons||[])).catch(()=>setCoupons([]));
  try{ setCollected(localStorage.getItem("ms-coupon")||""); }catch{} },[]);
 const collect=(code:string)=>{ setCollected(code);
  try{ localStorage.setItem("ms-coupon",code);
   navigator.clipboard?.writeText(code); }catch{} };
 return <div className="pb-4">
  <PageHead title="Vouchers & coupons"
   sub="Collect a voucher and it applies automatically at checkout."/>
  {coupons===null
   ?<div className="mt-5 grid sm:grid-cols-2 gap-3" aria-label="Loading vouchers">
     {Array.from({length:4}).map((_,i)=><div key={i}
      className="h-28 rounded-3xl bg-white border border-violet-50 animate-pulse"/>)}</div>
   :coupons.length===0
   ?<div className="mt-6 bg-white rounded-3xl border border-violet-50 py-16 text-center px-4">
     <TicketPercent className="mx-auto text-zinc-300" size={48}/>
     <p className="mt-3 font-black text-lg">No vouchers right now</p>
     <p className="text-sm text-zinc-500 mt-1">
      New vouchers appear here automatically. Meanwhile, real discounts are live.</p>
     <div className="mt-5 flex gap-2 justify-center flex-wrap">
      <Link href="/deals"><Button><Zap size={15}/>See Flash Sale deals</Button></Link>
      <Link href="/"><Button variant="outline">Browse products</Button></Link>
     </div></div>
   :<div className="mt-5 grid sm:grid-cols-2 gap-3">
     {[...new Map(coupons.map((c:any)=>[c.code,c])).values()].map((c:any)=>
      <div key={c.code}
       className="rounded-3xl border-2 border-dashed border-amber-300 bg-amber-50 p-5 flex items-center gap-4 min-w-0">
       <span className="bg-white rounded-2xl p-3 text-amber-600 shrink-0">
        <TicketPercent size={24}/></span>
       <div className="flex-1 min-w-0">
        <p className="font-black text-xl text-rose-600">{c.percent}% OFF</p>
        <p className="font-bold tracking-wide truncate">{c.code}</p>
        <p className="text-xs text-zinc-500">One voucher per order · applies at checkout</p>
       </div>
       <button onClick={()=>collect(c.code)}
        className={`rounded-full px-4 h-10 text-sm font-black shrink-0 text-white ${
          collected===c.code?"bg-emerald-600":"grad"}`}>
        {collected===c.code
          ?<span className="inline-flex items-center gap-1"><Check size={15}/>Collected</span>
          :"Collect"}</button>
      </div>)}
    </div>}
  <section className="mt-6 bg-white rounded-3xl border border-violet-50 p-5">
   <h2 className="font-black">How vouchers work</h2>
   <ol className="mt-2 grid gap-1.5 text-sm text-zinc-600 list-decimal pl-5">
    <li>Tap Collect — the code is saved on this device and copied.</li>
    <li>Add products to your cart and go to checkout.</li>
    <li>The discount shows in your order summary before you pay.</li>
   </ol>
   <div className="mt-4 flex gap-2 flex-wrap">
    <Link href="/cart"><Button variant="outline" size="sm">
     <ShoppingBag size={15}/>Go to cart</Button></Link>
    <Link href="/deals"><Button variant="outline" size="sm">
     <Zap size={15}/>Flash Sale deals</Button></Link>
   </div>
  </section>
 </div>;
}
