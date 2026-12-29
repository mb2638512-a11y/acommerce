"use client"; import { use, useEffect, useState } from "react"; import Link from "next/link"; import { Star } from "lucide-react";
import { Button } from "@/components/ui/button"; import { useStore } from "@/components/store"; import { money } from "@/lib/utils";
export default function Product({params}:{params:Promise<{id:string}>}){ const {id}=use(params); const [p,setP]=useState<any>(null); const [related,setRelated]=useState<any[]>([]); const [reviews,setReviews]=useState<any[]>([]); const [qty,setQty]=useState(1); const [img,setImg]=useState(""); const [ship,setShip]=useState<any>(null); const [country,setCountry]=useState("PK"); const [form,setForm]=useState({name:"",stars:5,text:""}); const {add}=useStore();
 useEffect(()=>{ const pid=id.replace(/[^0-9]/g,""); if(pid) fetch(`/api/delivery?id=${pid}&qty=${qty}&country=${country}`).then(r=>r.json()).then(d=>setShip(d.estimate)).catch(()=>setShip(null)); },[id,qty,country]);
 useEffect(()=>{ fetch(`/api/products?id=${encodeURIComponent(id)}`).then(r=>r.json()).then(d=>{ setP(d.product||null); setRelated(d.related||[]); }); fetch(`/api/reviews?productId=${id}`).then(r=>r.json()).then(d=>setReviews(d.reviews)); },[id]);
 if(!p) return <p className="py-20 text-center text-zinc-500">Loading product…</p>;
 return <div className="mt-4"><div className="grid md:grid-cols-2 gap-6 bg-white rounded-3xl border p-4 sm:p-6">
  <div><img src={img||p.imageUrl} alt={p.name} className="w-full aspect-square object-cover rounded-2xl bg-zinc-50"/>
  {(p.images||[]).length>1&&<div className="mt-2 flex gap-2 overflow-x-auto">{p.images.slice(0,8).map((src:string,i:number)=><button key={i} onClick={()=>setImg(src)} className={`shrink-0 rounded-xl border-2 ${(img||p.imageUrl)===src?"border-violet-500":"border-transparent"}`}><img src={src} alt="" className="w-16 h-16 object-cover rounded-xl"/></button>)}</div>}</div>
  <div><p className="text-xs uppercase font-bold text-violet-600">{p.category} · SKU {p.sku}</p><h1 className="mt-1 text-2xl sm:text-3xl font-black">{p.name}</h1>
  <p className="mt-2 flex items-center gap-1 text-amber-500 font-bold"><Star size={16} fill="currentColor"/>{p.rating}<span className="text-zinc-400 font-normal text-sm">· {p.stock} in stock{p.soldCount?` · ${p.soldCount} sold`:""}</span></p>
  <p className="mt-3 text-zinc-600 leading-relaxed">{p.description}</p>
  <div className="mt-4 flex items-baseline gap-3"><span className="text-3xl font-black">{money(p.priceCents)}</span>{p.compareAtCents>p.priceCents&&<s className="text-zinc-400">{money(p.compareAtCents)}</s>}</div>
  <div className="mt-5 flex items-center gap-3"><div className="flex items-center border rounded-full"><button className="w-10 h-11" onClick={()=>setQty(Math.max(1,qty-1))}>−</button><span className="w-8 text-center font-bold">{qty}</span><button className="w-10 h-11" onClick={()=>setQty(qty+1)}>+</button></div>
  <Button size="lg" onClick={()=>add(p,qty)}>Add to cart</Button><Link href="/checkout" onClick={()=>add(p,qty)}><Button size="lg" variant="outline">Buy now</Button></Link></div>
  <div className="mt-5 border rounded-2xl p-4 text-sm space-y-2">
  <p className="font-bold">Delivery</p>
  <label className="flex items-center gap-2 text-zinc-600">Deliver to
   <select value={country} onChange={e=>setCountry(e.target.value)} className="h-9 rounded-lg border px-2">
    {[["PK","Pakistan"],["US","United States"],["GB","United Kingdom"],["AE","UAE"],["SA","Saudi Arabia"],["CA","Canada"],["AU","Australia"],["DE","Germany"],["FR","France"],["IN","India"],["BD","Bangladesh"],["TR","Türkiye"]].map(([c,n])=><option key={c} value={c}>{n}</option>)}
   </select></label>
  <p className="text-zinc-600">{ship?`Estimated delivery: ${ship.minDays??ship.maxDays}–${ship.maxDays??ship.minDays} days`:"Estimated delivery: 10–25 days"} · <b className="text-emerald-600">Free delivery</b></p>
  <p className="text-zinc-500">Cash on Delivery available — pay in cash when your order arrives. Bank transfer also accepted. Track your order anytime with your Order ID.</p>
 </div></div></div>
  <section className="mt-6 bg-white rounded-3xl border p-5"><h2 className="font-black text-lg">Reviews</h2>
  {reviews.length===0?<p className="text-sm text-zinc-500 mt-2">No reviews yet. Be the first.</p>:reviews.map((r,i)=><div key={i} className="border-t py-3"><p className="font-bold text-sm">{r.name} <span className="text-amber-500">{"★".repeat(r.stars)}</span></p><p className="text-sm text-zinc-600">{r.text}</p></div>)}
  <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]" onSubmit={async e=>{e.preventDefault(); await fetch("/api/reviews",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:id,...form})}); setReviews([{...form,createdAt:""},...reviews]); setForm({name:"",stars:5,text:""});}}>
  <input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Your name" className="h-11 rounded-xl border px-3"/>
  <select value={form.stars} onChange={e=>setForm({...form,stars:+e.target.value})} className="h-11 rounded-xl border px-3">{[5,4,3,2,1].map(s=><option key={s} value={s}>{s} stars</option>)}</select>
  <textarea required value={form.text} onChange={e=>setForm({...form,text:e.target.value})} placeholder="Write your review…" className="rounded-xl border px-3 py-2 sm:col-span-2"/><Button className="sm:col-span-2">Post review</Button></form></section>
  {related.length>0&&<section className="mt-6"><h2 className="font-black text-lg">Related products</h2><div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">{related.map(r=><Link key={r.id} href={`/product/${r.id}`} className="bg-white rounded-2xl border overflow-hidden"><img src={r.imageUrl} alt={r.name} className="aspect-square w-full object-cover"/><div className="p-3"><p className="text-sm font-semibold line-clamp-2">{r.name}</p><p className="font-black mt-1">{money(r.priceCents)}</p></div></Link>)}</div></section>}
 </div>;
}
