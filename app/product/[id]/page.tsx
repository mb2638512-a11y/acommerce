"use client"; import { use, useEffect, useState } from "react"; import Link from "next/link"; import { Star } from "lucide-react";
import { Button } from "@/components/ui/button"; import { useStore } from "@/components/store"; import { money } from "@/lib/utils";
export default function Product({params}:{params:Promise<{id:string}>}){ const {id}=use(params); const [p,setP]=useState<any>(null); const [related,setRelated]=useState<any[]>([]); const [reviews,setReviews]=useState<any[]>([]); const [qty,setQty]=useState(1); const [form,setForm]=useState({name:"",stars:5,text:""}); const {add}=useStore();
 useEffect(()=>{ fetch("/api/products").then(r=>r.json()).then(d=>{ const f=d.products.find((x:any)=>x.id===id); setP(f); setRelated(d.products.filter((x:any)=>x.category===f?.category&&x.id!==id).slice(0,4)); }); fetch(`/api/reviews?productId=${id}`).then(r=>r.json()).then(d=>setReviews(d.reviews)); },[id]);
 if(!p) return <p className="py-20 text-center text-zinc-500">Loading product…</p>;
 return <div className="mt-4"><div className="grid md:grid-cols-2 gap-6 bg-white rounded-3xl border p-4 sm:p-6">
  <img src={p.imageUrl} alt={p.name} className="w-full aspect-square object-cover rounded-2xl bg-zinc-50"/>
  <div><p className="text-xs uppercase font-bold text-violet-600">{p.category} · SKU {p.sku}</p><h1 className="mt-1 text-2xl sm:text-3xl font-black">{p.name}</h1>
  <p className="mt-2 flex items-center gap-1 text-amber-500 font-bold"><Star size={16} fill="currentColor"/>{p.rating}<span className="text-zinc-400 font-normal text-sm">· {p.stock} in stock</span></p>
  <p className="mt-3 text-zinc-600 leading-relaxed">{p.description}</p>
  <div className="mt-4 flex items-baseline gap-3"><span className="text-3xl font-black">{money(p.priceCents)}</span>{p.compareAtCents>p.priceCents&&<s className="text-zinc-400">{money(p.compareAtCents)}</s>}</div>
  <div className="mt-5 flex items-center gap-3"><div className="flex items-center border rounded-full"><button className="w-10 h-11" onClick={()=>setQty(Math.max(1,qty-1))}>−</button><span className="w-8 text-center font-bold">{qty}</span><button className="w-10 h-11" onClick={()=>setQty(qty+1)}>+</button></div>
  <Button size="lg" onClick={()=>add(p,qty)}>Add to cart</Button><Link href="/checkout" onClick={()=>add(p,qty)}><Button size="lg" variant="outline">Buy now</Button></Link></div>
  <p className="mt-4 text-sm text-zinc-500">Cash on Delivery available · Bank transfer accepted · Easy order tracking</p></div></div>
  <section className="mt-6 bg-white rounded-3xl border p-5"><h2 className="font-black text-lg">Reviews</h2>
  {reviews.length===0?<p className="text-sm text-zinc-500 mt-2">No reviews yet. Be the first.</p>:reviews.map((r,i)=><div key={i} className="border-t py-3"><p className="font-bold text-sm">{r.name} <span className="text-amber-500">{"★".repeat(r.stars)}</span></p><p className="text-sm text-zinc-600">{r.text}</p></div>)}
  <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]" onSubmit={async e=>{e.preventDefault(); await fetch("/api/reviews",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:id,...form})}); setReviews([{...form,createdAt:""},...reviews]); setForm({name:"",stars:5,text:""});}}>
  <input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Your name" className="h-11 rounded-xl border px-3"/>
  <select value={form.stars} onChange={e=>setForm({...form,stars:+e.target.value})} className="h-11 rounded-xl border px-3">{[5,4,3,2,1].map(s=><option key={s} value={s}>{s} stars</option>)}</select>
  <textarea required value={form.text} onChange={e=>setForm({...form,text:e.target.value})} placeholder="Write your review…" className="rounded-xl border px-3 py-2 sm:col-span-2"/><Button className="sm:col-span-2">Post review</Button></form></section>
  {related.length>0&&<section className="mt-6"><h2 className="font-black text-lg">Related products</h2><div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">{related.map(r=><Link key={r.id} href={`/product/${r.id}`} className="bg-white rounded-2xl border overflow-hidden"><img src={r.imageUrl} alt={r.name} className="aspect-square w-full object-cover"/><div className="p-3"><p className="text-sm font-semibold line-clamp-2">{r.name}</p><p className="font-black mt-1">{money(r.priceCents)}</p></div></Link>)}</div></section>}
 </div>;
}
