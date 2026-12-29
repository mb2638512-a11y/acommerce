"use client"; import { Suspense, useEffect, useState } from "react"; import { useSearchParams } from "next/navigation"; import { Button } from "@/components/ui/button"; import { money } from "@/lib/utils";
function TrackInner(){ const params=useSearchParams(); const [id,setId]=useState(params.get("order")||""); const [o,setO]=useState<any>(null); const [err,setErr]=useState("");
 const justPaid=params.get("paid")==="1";
 const lookup=async(orderId:string)=>{ const r=await fetch(`/api/track?id=${encodeURIComponent(orderId)}`); const d=await r.json(); if(r.ok){setO(d.order);setErr("");}else{setO(null);setErr(d.error);} };
 useEffect(()=>{ const oid=params.get("order"); if(oid) lookup(oid); },[]); // eslint-disable-line react-hooks/exhaustive-deps
 // Auto-refresh jab tak delivered/cancelled na ho.
 useEffect(()=>{ if(!o||["delivered","cancelled"].includes(o.status))return;
  const t=setInterval(()=>{ if(!document.hidden) lookup(o.id); },30_000);
  return ()=>clearInterval(t); },[o?.id,o?.status]); // eslint-disable-line react-hooks/exhaustive-deps
 return <div className="mt-6 max-w-xl mx-auto bg-white rounded-3xl border p-6"><h1 className="text-xl font-black">Track your order</h1>
 {justPaid&&<div className="mt-4 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800"><b>Payment received — thank you!</b><span className="block mt-1">Your order is confirmed and being prepared. Tracking will appear here once it ships.</span></div>}
 <form className="mt-4 flex gap-2" onSubmit={e=>{e.preventDefault(); lookup(id);}}>
 <input value={id} onChange={e=>setId(e.target.value)} placeholder="Order ID e.g. MS…" className="flex-1 h-11 rounded-full border px-4 uppercase"/><Button>Track</Button></form>
 {err&&<p className="mt-3 text-sm text-red-600">{err}</p>}
 {o&&<div className="mt-5 border-t pt-4 text-sm space-y-1"><p>Order <b>{o.id}</b> · Status <b className="capitalize">{o.status}</b></p><p>Total <b>{money(o.totalCents)}</b> · {o.payment==="card"?"Card payment":o.payment==="cod"?"Cash on Delivery":"Bank transfer"}{o.paid?" · Paid ✓":""}</p><div className="flex gap-1 my-3">{["pending","confirmed","processing","shipped","delivered"].map((st,i,arr)=><div key={st} className="flex-1"><div className={`h-1.5 rounded-full ${arr.indexOf(o.status)>=i?"bg-violet-600":"bg-zinc-200"}`}/><p className="text-[10px] capitalize text-zinc-500 mt-1">{st}</p></div>)}</div>
 <ol className="mt-4 space-y-0">
  {[["pending","Order received","We have your order and payment details."],
    ["confirmed","Payment confirmed","Your order is confirmed and being prepared."],
    ["processing","Preparing","Your parcel is being packed for dispatch."],
    ["shipped","Shipped","Your parcel is on its way — tracking below."],
    ["delivered","Delivered","Your parcel has arrived. Enjoy!"]]
   .map(([st,title,desc],i,arr)=>{const done=arr.findIndex(x=>x[0]===o.status)>=i;return (
   <li key={st} className="flex gap-3">
    <div className="flex flex-col items-center"><span className={`w-3.5 h-3.5 rounded-full border-2 ${done?"bg-violet-600 border-violet-600":"bg-white border-zinc-300"}`}/>
    {i<arr.length-1&&<span className={`w-0.5 flex-1 min-h-6 ${done?"bg-violet-300":"bg-zinc-200"}`}/>}</div>
    <div className="pb-4"><p className={`font-bold ${done?"":"text-zinc-400"}`}>{title}</p>
    <p className="text-xs text-zinc-500">{desc}</p></div></li>);})}
 </ol>
 {o.trackingNumber&&<p>Tracking number <b>{o.trackingNumber}</b>{o.trackingStatus?` · ${o.trackingStatus}`:""}</p>}
 {!["delivered","cancelled"].includes(o.status)&&<p className="text-[11px] text-zinc-400">This page refreshes automatically every 30 seconds.</p>}
 {o.items.map((i:any,ix:number)=><p key={ix} className="text-zinc-600">{i.name} × {i.qty}</p>)}
 <p className="text-zinc-500">{o.paid?"Payment confirmed — nothing more to pay. Delivery time is confirmed after order and tracking updates here.":o.payment==="bank"?"Bank transfer details are shared after confirmation — your order ships once payment arrives.":""}</p></div>}</div>;
}
export default function Track(){ return <Suspense><TrackInner/></Suspense>; }
