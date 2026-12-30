"use client"; import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation"; import Link from "next/link";
import { PackageSearch, Copy, Check, Truck, RotateCcw, HelpCircle, RefreshCw, ShoppingCart, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button"; import { thumb } from "@/lib/utils";
import { useStore } from "@/components/store"; import { PageHead } from "@/components/page-head";

const STEPS=[["pending","Order received","We have your order and payment details."],
 ["confirmed","Payment confirmed","Your order is confirmed and being prepared."],
 ["processing","Preparing","Your parcel is being packed for dispatch."],
 ["shipped","Shipped","Your parcel is on its way — tracking below."],
 ["delivered","Delivered","Your parcel has arrived. Enjoy!"]] as const;
const payLabel=(p:string)=>p==="paypal"?"PayPal":p==="twocheckout"?"Card payment"
 :p==="stripe"||p==="card"?"Card payment":p==="cod"?"Cash on Delivery":"Bank transfer";

// Track page advanced: search, recent orders, timeline, tracking copy, asal
// delivery estimate (data na ho to andaza nahi), items, reorder, cancel
// request, invoice, help/refund links, auto-refresh.
function TrackInner(){
 const params=useSearchParams();
 const [id,setId]=useState(params.get("order")||"");
 const [o,setO]=useState<any>(null); const [err,setErr]=useState("");
 const [busy,setBusy]=useState(false); const [mine,setMine]=useState<any[]>([]);
 const [cancelPhone,setCancelPhone]=useState(""); const [cancelMsg,setCancelMsg]=useState("");
 const [copied,setCopied]=useState(false); const [estimate,setEstimate]=useState<any>(null);
 const [copiedId,setCopiedId]=useState(false); const [shared,setShared]=useState(false);
 const {add,toast,fmt=(c:number)=>"$"+(c/100).toFixed(2),fmtUsd=(c:number)=>"$"+(c/100).toFixed(2),currency="PKR"}=useStore()||{};
 const justPaid=params.get("paid")==="1";
 const lookup=async(orderId:string,quiet=false)=>{
  if(!orderId.trim()) return;
  if(!quiet) setBusy(true);
  try{ const r=await fetch(`/api/track?id=${encodeURIComponent(orderId.trim())}`);
   const d=await r.json().catch(()=>({}));
   if(r.ok){ setO(d.order); setErr(""); }
   else if(!quiet){ setO(null); setErr(d.error||"Order not found"); }
  }catch{ if(!quiet) setErr("Could not load your order. Check your connection."); }
  finally{ if(!quiet) setBusy(false); }
 };
 useEffect(()=>{ const oid=params.get("order"); if(oid) lookup(oid);
  try{ setMine(JSON.parse(localStorage.getItem("ms-my-orders")||"[]")); }catch{} },
  []); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{ if(!o||["delivered","cancelled"].includes(o.status)) return;
  const t=setInterval(()=>{ if(!document.hidden) lookup(o.id,true); },30_000);
  return ()=>clearInterval(t); },[o?.id,o?.status]); // eslint-disable-line
 // Delivery estimate asal supplier data se; na mile to line hi nahi dikhti.
 useEffect(()=>{ setEstimate(null);
  if(!o?.items?.length||["delivered","cancelled"].includes(o.status)) return;
  const items=o.items.filter((i:any)=>i.id)
    .map((i:any)=>`${String(i.id).replace(/^(ms|aliexpress)-/,"")}:${i.qty}`).join(",");
  if(!items) return;
  let live=true;
  fetch(`/api/delivery?items=${encodeURIComponent(items)}&country=${encodeURIComponent(o.country||"PK")}`)
   .then(r=>r.json()).then(d=>{ if(live&&d.estimate) setEstimate(d.estimate); })
   .catch(()=>{});
  return ()=>{live=false;};
 },[o?.id,o?.status]); // eslint-disable-line
 const copyTracking=async()=>{ try{
   await navigator.clipboard.writeText(o.trackingNumber);
   setCopied(true); setTimeout(()=>setCopied(false),2000);
   toast?.("Tracking number copied"); }catch{} };
 const copyOrderId=async()=>{ try{
   await navigator.clipboard.writeText(o.id);
   setCopiedId(true); setTimeout(()=>setCopiedId(false),2000);
   toast?.("Order ID copied"); }catch{} };
 const shareTracking=async()=>{
   const url=`${window.location.origin}/track?order=${encodeURIComponent(o.id)}`;
   const text=`Track my Museshop order ${o.id}: ${url}`;
   try{ if(navigator.share) await navigator.share({title:"Museshop order tracking",text,url});
     else{ await navigator.clipboard.writeText(url); setShared(true);
       setTimeout(()=>setShared(false),2000); toast?.("Tracking link copied"); } }catch{} };
 const reorder=(items:any[])=>{ items.forEach((i:any)=>add?.(i,i.qty));
  toast?.("Added to cart"); };
 const stepIdx=STEPS.findIndex(x=>x[0]===o?.status);
 // Buy again: puranay orders ke asal items, duplicate hata kar.
 const buyAgain=[...new Map(mine.flatMap((m:any)=>m.items||[])
   .filter((i:any)=>i.id).map((i:any)=>[i.id+"|"+(i.skuId||""),i])).values()].slice(0,10);

 return <div className="pb-4 max-w-2xl mx-auto">
  <PageHead title="Track your order"
   sub="Enter your Order ID to see live status and tracking."/>
  <div className="mt-4 bg-white rounded-3xl border border-violet-50 p-4 sm:p-6">
   {justPaid&&<div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800">
    <b>Payment received — thank you!</b>
    <span className="block mt-1">Your order is confirmed and being prepared.
     Tracking will appear here once it ships.</span></div>}
   <form className="mt-1 flex gap-2" onSubmit={e=>{e.preventDefault(); lookup(id);}}>
    <label className="flex-1 min-w-0 flex items-center gap-2 rounded-full border-2 border-violet-500/70 px-4 h-11 bg-white">
     <PackageSearch size={18} className="text-violet-600 shrink-0"/>
     <input value={id} onChange={e=>setId(e.target.value)}
      placeholder="Order ID e.g. MS…" aria-label="Order ID"
      className="flex-1 min-w-0 outline-none uppercase text-sm bg-transparent"/></label>
    <Button disabled={busy} className="shrink-0">
     {busy?<RefreshCw size={16} className="animate-spin"/>:"Track"}</Button>
   </form>
   {err&&<p className="mt-3 text-sm font-semibold text-rose-600">{err}</p>}

   {mine.length>0&&<div className="mt-5 border-t pt-4">
    <h2 className="font-black text-sm">Your recent orders on this device</h2>
    <div className="mt-2 grid gap-2">{mine.map((m:any)=>
     <div key={m.id} className="flex items-center gap-3 border border-violet-50 rounded-2xl px-3 py-2.5 min-w-0">
      <button className="flex-1 text-left min-w-0"
       onClick={()=>{setId(m.id);lookup(m.id);}}>
       <b className="block text-sm truncate">{m.id}</b>
       <span className="text-xs text-zinc-500">
        {new Date(m.at).toLocaleDateString()} · {fmt(m.totalCents)}</span>
      </button>
      {(m.items||[]).length>0&&<button
       className="text-xs font-black text-violet-700 underline shrink-0"
       onClick={()=>reorder(m.items)}>Reorder</button>}
     </div>)}
    </div></div>}

   {buyAgain.length>0&&<div className="mt-5 border-t pt-4">
    <h2 className="font-black text-sm">Buy again</h2>
    <p className="text-xs text-zinc-500 mt-0.5">From your previous orders on this device. Price is checked live at checkout.</p>
    <div className="mt-2.5 flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
     {buyAgain.map((i:any)=><div key={i.id+"|"+(i.skuId||"")}
       className="shrink-0 w-32 border border-violet-50 rounded-2xl p-2">
       <Link href={`/product/${i.id}`}>
        <img src={thumb(i.imageUrl,350)} alt={i.name} loading="lazy" decoding="async"
         className="w-full aspect-square object-cover rounded-xl bg-zinc-50"/>
        <span className="block mt-1 text-[11px] font-medium line-clamp-2">{i.name}</span>
        <span className="block text-xs font-black text-rose-600">{fmt(i.priceCents)}</span>
       </Link>
       <Button size="sm" className="mt-1.5 w-full"
        onClick={()=>{ add?.(i,1); toast?.("Added to cart"); }}>
        <ShoppingCart size={13}/>Add</Button>
      </div>)}
    </div></div>}

   {o&&<div className="mt-5 border-t pt-4">
    <div className="flex items-start gap-3 flex-wrap">
     <div className="flex-1 min-w-[180px]">
      <p className="text-sm flex items-center gap-2 flex-wrap">Order <b>{o.id}</b>
       <button type="button" onClick={copyOrderId}
        className="inline-flex items-center gap-1 text-xs font-black text-violet-700 border border-violet-100 rounded-full px-2.5 h-7">
        {copiedId?<Check size={13}/>:<Copy size={13}/>}{copiedId?"Copied":"Copy ID"}</button>
       <button type="button" onClick={shareTracking}
        className="inline-flex items-center gap-1 text-xs font-black text-violet-700 border border-violet-100 rounded-full px-2.5 h-7">
        {shared?<Check size={13}/>:<Share2 size={13}/>}{shared?"Link copied":"Share tracking"}</button></p>
      <p className="text-xs text-zinc-500 mt-0.5">
       Placed {new Date(o.createdAt).toLocaleString()}</p>
     </div>
     <span className={`rounded-full px-3 py-1 text-xs font-black capitalize ${
       o.status==="delivered"?"bg-emerald-100 text-emerald-800"
       :o.status==="cancelled"?"bg-rose-100 text-rose-700"
       :"bg-violet-100 text-violet-800"}`}>{o.status}</span>
    </div>
    <p className="mt-2 text-sm">Total <b>{fmt(o.totalCents)}</b> · {payLabel(o.payment)}
     {o.paid?<span className="text-emerald-700 font-bold"> · Paid ✓</span>
            :<span className="text-amber-700 font-bold"> · Payment pending</span>}</p>
    {estimate&&<p className="mt-2 text-sm font-semibold inline-flex items-center gap-1.5 flex-wrap">
     <Truck size={16} className="text-emerald-600"/>
     Estimated delivery: {estimate.minDays!=null&&estimate.maxDays!=null
       ?`${estimate.minDays}–${estimate.maxDays} days`
       :`${estimate.maxDays??estimate.minDays} days`}
     {(()=>{ const base=new Date(o.createdAt).getTime();
       const fmtD=(d:number)=>new Date(base+d*86_400_000)
         .toLocaleDateString(undefined,{day:"numeric",month:"short"});
       return estimate.minDays!=null&&estimate.maxDays!=null
         ?<span className="text-zinc-500 font-semibold">
           (arrives {fmtD(estimate.minDays)} – {fmtD(estimate.maxDays)})</span>:null; })()}
     · Delivery fee paid with order</p>}

    {o.status!=="cancelled"&&<>
     <p className="mt-4 text-xs font-black text-zinc-500">
      {stepIdx>=0?`Step ${stepIdx+1} of ${STEPS.length} · ${Math.round((stepIdx+1)/STEPS.length*100)}%`:""}</p>
     <div className="flex gap-1 my-2">{STEPS.map(([st],i)=>
      <div key={st} className="flex-1 min-w-0">
       <div className={`h-1.5 rounded-full ${stepIdx>=i?"bg-violet-600":"bg-zinc-200"}`}/>
       <p className="text-[9px] sm:text-[10px] capitalize text-zinc-500 mt-1 truncate">{st}</p>
      </div>)}</div>
     <ol className="mt-2">
      {STEPS.map(([st,title,desc],i)=>{ const done=stepIdx>=i; return (
       <li key={st} className="flex gap-3">
        <div className="flex flex-col items-center">
         <span className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 ${
           done?"bg-violet-600 border-violet-600":"bg-white border-zinc-300"} ${
           i===stepIdx&&o.status!=="delivered"?"ring-4 ring-violet-200 animate-pulse":""}`}/>
         {i<STEPS.length-1&&<span className={`w-0.5 flex-1 min-h-6 ${
           done?"bg-violet-300":"bg-zinc-200"}`}/>}</div>
        <div className="pb-4 min-w-0">
         <p className={`font-bold text-sm ${done?"":"text-zinc-400"}`}>{title}</p>
         <p className="text-xs text-zinc-500">{desc}
          {i===0&&<span className="block font-semibold text-zinc-600 mt-0.5">
           {new Date(o.createdAt).toLocaleString()}</span>}
          {i===stepIdx&&o.status!=="delivered"&&
           <span className="block font-black text-violet-700 mt-0.5">You are here</span>}
         </p></div></li>); })}
     </ol></>}

    {o.trackingNumber&&<div className="rounded-2xl bg-violet-50 border border-violet-100 p-3.5 flex items-center gap-3 flex-wrap">
     <div className="flex-1 min-w-[160px]">
      <p className="text-[11px] font-black uppercase tracking-wider text-zinc-500">Tracking number</p>
      <p className="font-black break-all">{o.trackingNumber}</p>
      {o.trackingStatus&&<p className="text-xs text-zinc-600 mt-0.5">{o.trackingStatus}</p>}
     </div>
     <Button type="button" variant="outline" size="sm" onClick={copyTracking}>
      {copied?<Check size={15}/>:<Copy size={15}/>}{copied?"Copied":"Copy"}</Button>
    </div>}
    {!["delivered","cancelled"].includes(o.status)&&
     <p className="mt-3 text-[11px] text-zinc-400">
      This page refreshes automatically every 30 seconds.</p>}

    <h2 className="mt-5 font-black text-sm">Items in this order</h2>
    <div className="mt-2 grid gap-2">
     {o.items.map((i:any,ix:number)=>
      <div key={ix} className="flex items-center gap-3 border border-violet-50 rounded-2xl p-2.5 min-w-0">
       {i.imageUrl?<img src={thumb(i.imageUrl,160)} alt="" loading="lazy" decoding="async"
         className="w-12 h-12 rounded-xl object-cover bg-zinc-50 shrink-0"/>
        :<span className="w-12 h-12 rounded-xl bg-zinc-50 grid place-items-center shrink-0">
          <PackageSearch size={18} className="text-zinc-300"/></span>}
       <div className="flex-1 min-w-0">
        {i.id?<Link href={`/product/${i.id}`}
          className="text-sm font-semibold line-clamp-2">{i.name}</Link>
         :<p className="text-sm font-semibold line-clamp-2">{i.name}</p>}
        <p className="text-xs text-zinc-500">× {i.qty}</p>
       </div>
       <b className="text-sm shrink-0">{fmt(i.priceCents*i.qty)}</b>
      </div>)}
    </div>

    <div className="flex gap-2 flex-wrap pt-4">
     <Button type="button" variant="outline" size="sm"
      onClick={()=>window.print()}>Print invoice</Button>
     {mine.find((m:any)=>m.id===o.id)?.items?.length>0&&
      <Button type="button" variant="outline" size="sm"
       onClick={()=>reorder(mine.find((m:any)=>m.id===o.id).items)}>Reorder</Button>}
     <Link href="/refund-policy"><Button type="button" variant="outline" size="sm">
      <RotateCcw size={14}/>Refund policy</Button></Link>
     <Link href="/contact"><Button type="button" variant="outline" size="sm">
      <HelpCircle size={14}/>Need help?</Button></Link>
    </div>
    <div className="hidden print:block border rounded-2xl p-4 mt-3">
     <p className="font-black text-lg">Museshop — Invoice</p>
     <p>Order {o.id} · {new Date(o.createdAt).toLocaleString()}</p>
     {o.items.map((i:any,ix:number)=><p key={ix} className="flex justify-between gap-3">
      <span>{i.name} × {i.qty}</span><b>{fmt(i.priceCents*i.qty)}</b></p>)}
     <p className="flex justify-between border-t pt-2 mt-2"><span>Delivery fee</span><b>{o.deliveryFeeCents==null?"—":o.deliveryFeeCents===0?"Free":fmt(o.deliveryFeeCents)}</b></p>
     <p className="flex justify-between font-black"><span>Total</span><span>{fmt(o.totalCents)}</span></p>
     <p className="text-xs text-zinc-500 mt-2">Status: {o.status}{o.paid?" · Paid":""} · museshop.pages.dev</p>
    </div>

    {o.status==="pending"&&!o.paid&&<form className="mt-4 border-t pt-4 grid gap-2"
     onSubmit={async e=>{e.preventDefault(); setCancelMsg("");
      const r=await fetch("/api/track",{method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:o.id,phone:cancelPhone})});
      const d=await r.json().catch(()=>({}));
      setCancelMsg(r.ok?d.message:(d.error||"Could not send cancel request."));}}>
     <p className="font-bold text-sm">Cancel this order?</p>
     <p className="text-xs text-zinc-500">Only before payment and dispatch.
      Enter the phone number used on the order.</p>
     <div className="flex gap-2">
      <input required value={cancelPhone} onChange={e=>setCancelPhone(e.target.value)}
       placeholder="Phone number" inputMode="tel"
       className="flex-1 min-w-0 h-11 rounded-full border px-4 text-sm"/>
      <Button type="submit" variant="outline" className="shrink-0">Request cancel</Button>
     </div>
     {cancelMsg&&<p className="text-sm font-semibold text-violet-700">{cancelMsg}</p>}
    </form>}
    <p className="mt-4 text-sm text-zinc-500">
     {o.paid?"Payment confirmed — nothing more to pay. Tracking updates here as your parcel moves."
      :o.payment==="bank"?"Bank transfer details are shared after confirmation — your order ships once payment arrives."
      :"Complete your payment to confirm this order."}</p>
   </div>}
  </div>
  <p className="mt-4 text-center text-xs text-zinc-500">
   Parcel late or damaged? Read our{" "}
   <Link href="/refund-policy" className="font-bold text-violet-700 underline">refund policy</Link>
   {" "}or <Link href="/contact" className="font-bold text-violet-700 underline">contact us</Link>
   {" "}with your Order ID.</p>
 </div>;
}
export default function Track(){ return <Suspense><TrackInner/></Suspense>; }
