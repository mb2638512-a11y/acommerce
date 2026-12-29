"use client"; import { useState } from "react"; import { Button } from "@/components/ui/button"; import { money } from "@/lib/utils";
export default function Track(){ const [id,setId]=useState(""); const [o,setO]=useState<any>(null); const [err,setErr]=useState("");
 return <div className="mt-6 max-w-xl mx-auto bg-white rounded-3xl border p-6"><h1 className="text-xl font-black">Track your order</h1>
 <form className="mt-4 flex gap-2" onSubmit={async e=>{e.preventDefault(); const r=await fetch(`/api/track?id=${id}`); const d=await r.json(); if(r.ok){setO(d.order);setErr("");}else{setO(null);setErr(d.error);}}}>
 <input value={id} onChange={e=>setId(e.target.value)} placeholder="Order ID e.g. MS…" className="flex-1 h-11 rounded-full border px-4 uppercase"/><Button>Track</Button></form>
 {err&&<p className="mt-3 text-sm text-red-600">{err}</p>}
 {o&&<div className="mt-5 border-t pt-4 text-sm space-y-1"><p>Order <b>{o.id}</b> · Status <b className="capitalize">{o.status}</b></p><p>Total <b>{money(o.totalCents)}</b> · {o.payment==="cod"?"Cash on Delivery":"Bank transfer"}</p><div className="flex gap-1 my-3">{["pending","confirmed","processing","shipped","delivered"].map((st,i,arr)=><div key={st} className="flex-1"><div className={`h-1.5 rounded-full ${arr.indexOf(o.status)>=i?"bg-violet-600":"bg-zinc-200"}`}/><p className="text-[10px] capitalize text-zinc-500 mt-1">{st}</p></div>)}</div>
 {o.trackingNumber&&<p>Tracking number <b>{o.trackingNumber}</b>{o.trackingStatus?` · ${o.trackingStatus}`:""}</p>}
 {o.items.map((i:any,ix:number)=><p key={ix} className="text-zinc-600">{i.name} × {i.qty}</p>)}
 <p className="text-zinc-500">{o.payment==="cod"?"Please keep the cash ready — you pay when the order is delivered.":""}</p></div>}</div>;
}
