"use client"; import { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingBag, Trash2, Truck, ShieldCheck, TicketPercent, Check } from "lucide-react";
import { useStore } from "@/components/store"; import { PageHead } from "@/components/page-head";
import { thumb } from "@/lib/utils"; import { Button } from "@/components/ui/button";

// Cart ka alag page (drawer bhi barkarar): quantity, save for later, coupon
// asal validation, summary, checkout. Qeemat order par server verify karta hai.
export default function Cart(){
 const s=useStore()||{};
 const {cart=[],saved=[],total=0,count=0,setQty,remove,saveForLater,
  moveToCart,removeSaved,toast,country="PK",fmt=(c:number)=>"$"+(c/100).toFixed(2),countryName="Pakistan"}=s;
 const [coupon,setCoupon]=useState(""); const [percent,setPercent]=useState(0);
 const [couponMsg,setCouponMsg]=useState(""); const [quote,setQuote]=useState<any>(null);
 useEffect(()=>{ try{ const code=localStorage.getItem("ms-coupon")||"";
   if(code){ setCoupon(code); applyCoupon(code,true); } }catch{} },[]); // eslint-disable-line
 const applyCoupon=async(code:string,silent=false)=>{
  const clean=code.trim().toUpperCase(); if(!clean) return;
  try{ const r=await fetch("/api/coupons",{method:"POST",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({code:clean})});
   const d=await r.json().catch(()=>({}));
   if(r.ok&&d.percent){ setPercent(d.percent);
     setCouponMsg(`${clean} applied — ${d.percent}% off at checkout.`);
     try{localStorage.setItem("ms-coupon",clean);}catch{} }
   else{ setPercent(0); if(!silent) setCouponMsg("That coupon is not valid."); }
  }catch{ if(!silent) setCouponMsg("Could not check the coupon. Try again."); }
 };
 // Asal freight quote: kitne item free delivery par hain, kul fee kitni.
 const cartKey=cart.map((i:any)=>`${i.id}:${i.skuId||""}:${i.qty}`).join(",");
 useEffect(()=>{ if(!cart.length){setQuote(null);return;} let live=true;
  const t=setTimeout(()=>fetch("/api/checkout/quote",{method:"POST",
   headers:{"Content-Type":"application/json"},
   body:JSON.stringify({country,items:cart})}).then(r=>r.json())
   .then(d=>{if(live)setQuote(d.error?null:d);}).catch(()=>{}),350);
  return ()=>{live=false;clearTimeout(t);}; },[cartKey,country]); // eslint-disable-line
 const freeItems=quote?.items?.filter((i:any)=>i.freeDelivery).length??null;
 const discount=Math.round(total*percent/100);
 const itemRow=(i:any,savedRow=false)=>
  <div key={`${savedRow?"saved":"cart"}|${i.id}|${i.skuId||""}`}
   className="flex gap-3 bg-white rounded-2xl border border-violet-50 p-3 min-w-0">
   <Link href={`/product/${i.id}`} className="shrink-0">
    <img src={thumb(i.imageUrl,200)} alt="" loading="lazy" decoding="async"
     className="w-20 h-20 rounded-xl object-cover bg-zinc-50"/></Link>
   <div className="flex-1 min-w-0">
    <Link href={`/product/${i.id}`}
     className="font-semibold text-sm line-clamp-2">{i.name}</Link>
    {i.variantLabel&&<p className="text-xs text-zinc-500 mt-0.5">{i.variantLabel}</p>}
    <p className="mt-1 text-xs font-bold text-emerald-600 inline-flex items-center gap-1">
     <Truck size={13}/>Delivery fee to {countryName} added at checkout</p>
    <div className="mt-2 flex items-center gap-2 flex-wrap">
     {!savedRow&&<div className="flex items-center border rounded-full text-sm">
      <button className="w-8 h-8" aria-label="Decrease quantity"
       onClick={()=>setQty?.(i,i.qty-1)}>−</button>
      <span className="w-7 text-center font-bold">{i.qty}</span>
      <button className="w-8 h-8" aria-label="Increase quantity"
       onClick={()=>setQty?.(i,i.qty+1)}>+</button></div>}
     <b className="text-sm">{fmt(i.priceCents*(savedRow?1:i.qty))}</b>
     {savedRow
      ?<button onClick={()=>moveToCart?.(i)}
        className="text-xs font-black text-violet-700 underline">Move to cart</button>
      :<button onClick={()=>saveForLater?.(i)}
        className="text-xs font-black text-violet-700 underline">Save for later</button>}
    </div>
   </div>
   <button aria-label="Remove item" className="shrink-0 self-start p-1"
    onClick={()=>savedRow?removeSaved?.(i):remove?.(i)}>
    <Trash2 size={17} className="text-zinc-400"/></button>
  </div>;

 return <div className="pb-4">
  <PageHead title="Your cart"
   sub={count?`${count} item${count>1?"s":""} · Delivery fee added at checkout`
             :"Delivery fee added at checkout"}/>
  {cart.length===0&&saved.length===0
   ?<div className="mt-6 bg-white rounded-3xl border border-violet-50 py-16 text-center px-4">
     <ShoppingBag className="mx-auto text-zinc-300" size={48}/>
     <p className="mt-3 font-black text-lg">Your cart is empty</p>
     <p className="text-sm text-zinc-500 mt-1">Add something you love and it will show up here.</p>
     <div className="mt-5 flex gap-2 justify-center flex-wrap">
      <Link href="/"><Button>Continue shopping</Button></Link>
      <Link href="/deals"><Button variant="outline">See today&apos;s deals</Button></Link>
     </div></div>
   :<div className="mt-5 grid lg:grid-cols-[1fr_360px] gap-5 items-start">
     <div className="grid gap-3 min-w-0">
      {cart.map((i:any)=>itemRow(i))}
      {cart.length===0&&<p className="bg-white rounded-2xl border border-violet-50 p-4 text-sm text-zinc-500">
       Your cart is empty — your saved items are below.</p>}
      {saved.length>0&&<section className="mt-2">
       <h2 className="font-black text-base">Saved for later</h2>
       <div className="mt-3 grid gap-3">{saved.map((i:any)=>itemRow(i,true))}</div>
      </section>}
      <Link href="/" className="text-sm font-black text-violet-700 underline">
       Continue shopping</Link>
     </div>
     <aside className="bg-white rounded-3xl border border-violet-100 p-5 lg:sticky lg:top-20">
      <h2 className="font-black text-lg">Order summary</h2>
      <div className="mt-4">
       <label className="text-xs font-black text-zinc-500 flex items-center gap-1.5">
        <TicketPercent size={14} className="text-amber-600"/>Coupon code</label>
       <div className="mt-2 flex gap-2">
        <input value={coupon} onChange={e=>setCoupon(e.target.value)}
         placeholder="Coupon code"
         className="h-11 flex-1 min-w-0 rounded-xl border px-3 uppercase text-sm"/>
        <Button type="button" variant="outline"
         onClick={()=>applyCoupon(coupon)}>Apply</Button>
       </div>
       {couponMsg&&<p className={`mt-2 text-xs font-semibold inline-flex items-center gap-1 ${
         percent?"text-emerald-700":"text-rose-600"}`}>
        {percent>0&&<Check size={13}/>}{couponMsg}</p>}
      </div>
      {quote&&cart.length>0&&<div className="mt-4 rounded-2xl bg-emerald-50 border border-emerald-100 p-3.5"
       role="status" aria-label="Free delivery progress">
       <p className="text-sm font-black text-emerald-800 inline-flex items-center gap-1.5">
        <Truck size={16}/>{freeItems===cart.length
         ?`All ${cart.length} item${cart.length>1?"s":""} deliver free to ${countryName}`
         :`${freeItems} of ${cart.length} items deliver free to ${countryName}`}</p>
       <div className="mt-2 h-2 rounded-full bg-emerald-100 overflow-hidden" aria-hidden="true">
        <div className="h-full rounded-full bg-emerald-500 transition-all duration-500"
         style={{width:`${Math.round((freeItems||0)/cart.length*100)}%`}}/></div>
       <p className="mt-1.5 text-xs font-semibold text-emerald-700">
        {quote.deliveryFeeCents===0?"Delivery fee: Free"
         :`Delivery fee for the rest: ${fmt(quote.deliveryFeeCents)}${quote.deliveryFeeEstimated?" (estimated)":""} — shown separately at checkout`}
        {" · "}<Link href="/free-delivery" className="underline">Shop free-delivery items</Link></p>
      </div>}
      <dl className="mt-4 space-y-2 text-sm">
       <div className="flex justify-between"><dt className="text-zinc-500">Subtotal</dt>
        <dd className="font-bold">{fmt(total)}</dd></div>
       {discount>0&&<div className="flex justify-between text-emerald-700">
        <dt>Coupon ({percent}% off)</dt><dd className="font-bold">−{fmt(discount)}</dd></div>}
       <div className="flex justify-between"><dt className="text-zinc-500">Delivery</dt>
        <dd className="font-bold">{quote?(quote.deliveryFeeCents===0?"Free":fmt(quote.deliveryFeeCents)):"Added at checkout"}</dd></div>
       <div className="flex justify-between border-t pt-3 text-base">
        <dt className="font-black">Total</dt>
        <dd className="font-black">{fmt(Math.max(0,total-discount))}</dd></div>
      </dl>
      <Link href="/checkout" className={cart.length?"":"pointer-events-none opacity-50"}>
       <Button size="lg" className="mt-4 w-full" disabled={!cart.length}
        onClick={()=>{ if(coupon.trim()) try{
          localStorage.setItem("ms-coupon",coupon.trim().toUpperCase()); }catch{} }}>
        Checkout · {fmt(Math.max(0,total-discount))}</Button></Link>
      <p className="mt-3 text-[11px] text-center text-zinc-500 inline-flex items-center gap-1 w-full justify-center">
       <ShieldCheck size={13}/>Secure prepaid payment · Order tracking included</p>
      <p className="mt-1 text-[11px] text-center text-zinc-400">
       Final price is confirmed at checkout.</p>
     </aside>
    </div>}
 </div>;
}
