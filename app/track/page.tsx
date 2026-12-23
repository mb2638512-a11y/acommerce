"use client"; import { useState } from "react"; import { Button } from "@/components/ui/button"; import { money } from "@/lib/utils";
export default function Track(){ const [id,setId]=useState(""); const [o,setO]=useState<any>(null); const [err,setErr]=useState("");
 return <div className="mt-6 max-w-xl mx-auto bg-white rounded-3xl border p-6"><h1 className="text-xl font-black">Track your order</h1>
 <form className="mt-4 flex gap-2" onSubmit={async e=>{e.preventDefault(); const r=await fetch(`/api/track?id=${id}`); const d=await r.json(); if(r.ok){setO(d.order);setErr("");}else{setO(null);setErr(d.error);}}}>
 <input value={id} onChange={e=>setId(e.target.value)} placeholder="Order ID e.g. MS…" className="flex-1 h-11 rounded-full border px-4 uppercase"/><Button>Track</Button></form>
 {err&&<p className="mt-3 text-sm text-red-600">{err}</p>}
 {o&&<div className="mt-5 border-t pt-4 text-sm space-y-1"><p>Order <b>{o.id}</b> · Status <b className="capitalize">{o.status}</b></p><p>Total <b>{money(o.totalCents)}</b> · {o.payment==="cod"?"Cash on Delivery":"Bank transfer"}</p>{o.items.map((i:any)=><p key={i.id} className="text-zinc-600">{i.name} × {i.qty}</p>)}</div>}</div>;
}
