"use client"; import { use, useEffect, useState } from "react"; import Link from "next/link"; import { Star, ShieldCheck, Truck, RotateCcw, PackageSearch, X, ZoomIn, Heart } from "lucide-react";
import { COUNTRIES } from "@/lib/countries";
import { Button } from "@/components/ui/button"; import { useStore } from "@/components/store"; import { money } from "@/lib/utils";
export default function Product({params}:{params:Promise<{id:string}>}){ const {id}=use(params); const [p,setP]=useState<any>(null); const [related,setRelated]=useState<any[]>([]); const [reviews,setReviews]=useState<any[]>([]); const [qty,setQty]=useState(1); const [img,setImg]=useState(""); const [ship,setShip]=useState<any>(null); const [shipLoading,setShipLoading]=useState(true); const [country,setCountry]=useState("PK"); const [form,setForm]=useState({name:"",stars:5,text:""}); const [variant,setVariant]=useState<any>(null); const [zoom,setZoom]=useState(false); const [notFound,setNotFound]=useState(false); const {add,wish,toggleWish}=useStore();
 useEffect(()=>{ const pid=id.replace(/[^0-9]/g,""); if(!pid){setShipLoading(false);return;} setShip(null); setShipLoading(true); let live=true; fetch(`/api/delivery?id=${pid}&qty=${qty}&country=${country}`).then(r=>r.json()).then(d=>{if(live){setShip(d.estimate||null);setShipLoading(false);}}).catch(()=>{if(live){setShip(null);setShipLoading(false);}}); return ()=>{live=false;}; },[id,qty,country]);
 useEffect(()=>{ if(!p?.id)return; try{
   const prev=JSON.parse(localStorage.getItem("ms-recent-viewed")||"[]");
   const next=[{id:p.id,name:p.name,priceCents:p.priceCents,compareAtCents:p.compareAtCents,
     imageUrl:p.imageUrl,rating:p.rating,soldCount:p.soldCount,category:p.category},
     ...prev.filter((x:any)=>x.id!==p.id)].slice(0,12);
   localStorage.setItem("ms-recent-viewed",JSON.stringify(next)); }catch{} },[p?.id]);
 useEffect(()=>{ fetch(`/api/products?id=${encodeURIComponent(id)}`).then(r=>r.json()).then(d=>{ setP(d.product||null); setRelated(d.related||[]); if(!d.product)setNotFound(true); }).catch(()=>setNotFound(true)); fetch(`/api/reviews?productId=${id}`).then(r=>r.json()).then(d=>setReviews(d.reviews)); },[id]);
 if(!p) return notFound
  ?<div className="py-20 text-center"><p className="font-black text-lg">Product not found</p>
    <p className="text-sm text-zinc-500 mt-1">It may have sold out or moved.</p>
    <Link href="/"><Button className="mt-4">Continue shopping</Button></Link></div>
  :<div className="mt-4 grid md:grid-cols-2 gap-6 bg-white rounded-3xl border p-4 sm:p-6 animate-pulse" aria-label="Loading product">
    <div className="aspect-square bg-zinc-100 rounded-2xl"/><div className="space-y-3"><div className="h-4 w-1/4 bg-zinc-100 rounded"/><div className="h-8 w-full bg-zinc-100 rounded"/><div className="h-4 w-1/2 bg-zinc-100 rounded"/><div className="h-10 w-1/3 bg-zinc-100 rounded"/><div className="h-11 w-full bg-zinc-100 rounded-full"/></div></div>;
 const priceCents=variant?.priceCents||p.priceCents;
 const cartItem={...p,priceCents,...(variant?{skuId:variant.skuId,variantLabel:variant.label}:{})};
 return <div className="mt-4"><div className="grid md:grid-cols-2 gap-6 bg-white rounded-3xl border p-4 sm:p-6">
  <div><button onClick={()=>setZoom(true)} className="relative block w-full" aria-label="Zoom image">
  <img src={img||p.imageUrl} alt={p.name} className="w-full aspect-square object-cover rounded-2xl bg-zinc-50"/>
  <span className="absolute bottom-3 right-3 bg-black/55 text-white rounded-full p-2"><ZoomIn size={16}/></span></button>
  {zoom&&<div className="fixed inset-0 z-50 bg-black/85 grid place-items-center p-4" onClick={()=>setZoom(false)}>
   <img src={img||p.imageUrl} alt={p.name} className="max-h-[88vh] max-w-full rounded-2xl object-contain"/>
   <button className="absolute top-4 right-4 text-white bg-white/15 rounded-full p-2" aria-label="Close zoom"><X/></button></div>}
  {(p.images||[]).length>1&&<div className="mt-2 flex gap-2 overflow-x-auto">{p.images.slice(0,8).map((src:string,i:number)=><button key={i} onClick={()=>setImg(src)} className={`shrink-0 rounded-xl border-2 ${(img||p.imageUrl)===src?"border-violet-500":"border-transparent"}`}><img src={src} alt="" className="w-16 h-16 object-cover rounded-xl"/></button>)}</div>}</div>
  <div><p className="text-xs uppercase font-bold text-violet-600">{p.category} · SKU {p.sku}</p><h1 className="mt-1 text-2xl sm:text-3xl font-black">{p.name}</h1>
  <p className="mt-2 flex items-center gap-1 text-amber-500 font-bold"><Star size={16} fill="currentColor"/>{p.rating}<span className="text-zinc-400 font-normal text-sm">· {p.stock} in stock{p.soldCount?` · ${p.soldCount} sold`:""}</span></p>
  <p className="mt-3 text-zinc-600 leading-relaxed">{p.description}</p>
  <div className="mt-4 flex items-baseline gap-3 flex-wrap"><span className="text-3xl font-black text-rose-600">{money(priceCents)}</span>{p.compareAtCents>p.priceCents&&<><s className="text-zinc-400">{money(p.compareAtCents)}</s><span className="bg-rose-50 text-rose-600 text-xs font-black rounded-full px-2 py-0.5">-{Math.round((1-p.priceCents/p.compareAtCents)*100)}%</span></>}
  <button aria-label="Wishlist" onClick={()=>toggleWish(p.id)} className="ml-auto h-10 w-10 grid place-items-center rounded-full border border-violet-100"><Heart size={18} className={wish?.includes(p.id)?"text-pink-600":"text-zinc-400"} fill={wish?.includes(p.id)?"currentColor":"none"}/></button></div>
  {(p.variants||[]).length>1&&<div className="mt-5"><p className="font-bold text-sm mb-2">Choose an option{variant?`: ${variant.label}`:""}</p>
   <div className="flex flex-wrap gap-2">{p.variants.map((v:any,i:number)=>
    <button key={v.skuId||i} disabled={v.stock===0} onClick={()=>setVariant(v)}
     className={`rounded-full px-3 h-9 text-xs font-semibold border disabled:opacity-40 ${(variant?.skuId||p.skuId)===v.skuId?"grad text-white border-transparent":"border-violet-100 bg-white"}`}>
     {v.label} · {money(v.priceCents)}{v.stock===0?" · Sold out":""}</button>)}</div></div>}
  <div className="mt-5 flex items-center gap-3"><div className="flex items-center border rounded-full"><button className="w-10 h-11" onClick={()=>setQty(Math.max(1,qty-1))}>−</button><span className="w-8 text-center font-bold">{qty}</span><button className="w-10 h-11" onClick={()=>setQty(qty+1)}>+</button></div>
  <Button size="lg" onClick={()=>add(cartItem,qty,true)}>Add to cart</Button><Link href="/checkout" onClick={()=>add(cartItem,qty)}><Button size="lg" variant="outline">Buy now</Button></Link></div>
  <div className="mt-5 border rounded-2xl p-4 text-sm space-y-2">
  <p className="font-bold">Delivery</p>
  <label className="flex items-center gap-2 text-zinc-600">Deliver to
   <select value={country} onChange={e=>setCountry(e.target.value)} className="h-9 rounded-lg border px-2">
    {COUNTRIES.map(([c,n])=><option key={c} value={c}>{n}</option>)}
   </select></label>
  <p className="text-zinc-600">{shipLoading?"Checking delivery time…":ship?`Estimated delivery: ${ship.minDays??ship.maxDays}–${ship.maxDays??ship.minDays} days`:"Delivery time confirmed after order"} · <b className="text-emerald-600">Free delivery</b></p>
  <p className="text-zinc-500">Secure prepaid payment. Track your order anytime with your Order ID.</p>
  <div className="grid grid-cols-2 gap-2 pt-1 text-xs font-semibold">
   <span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} className="text-violet-600"/>Secure payment</span>
   <span className="inline-flex items-center gap-1.5"><Truck size={15} className="text-violet-600"/>Free delivery</span>
   <span className="inline-flex items-center gap-1.5"><PackageSearch size={15} className="text-violet-600"/>Order tracking</span>
   <Link href="/refund-policy" className="inline-flex items-center gap-1.5 underline"><RotateCcw size={15} className="text-violet-600"/>Refund policy</Link>
  </div>
 </div></div></div>
 <div className="fixed bottom-16 inset-x-0 z-40 md:hidden glass border-t border-violet-100 px-4 py-3 flex items-center gap-3">
  <div className="min-w-0"><p className="font-black">{money(priceCents)}</p>
  <p className="text-[11px] text-emerald-600 font-bold">Free delivery</p></div>
  <Button className="flex-1" onClick={()=>add(cartItem,qty,true)}>Add to cart</Button>
  <Link href="/checkout" onClick={()=>add(cartItem,qty)}><Button variant="outline">Buy now</Button></Link>
 </div>
  <section className="mt-6 bg-white rounded-3xl border p-5"><h2 className="font-black text-lg">Reviews</h2>
  {reviews.length===0?<p className="text-sm text-zinc-500 mt-2">No reviews yet. Be the first.</p>:reviews.map((r,i)=><div key={i} className="border-t py-3"><p className="font-bold text-sm">{r.name} <span className="text-amber-500">{"★".repeat(r.stars)}</span></p><p className="text-sm text-zinc-600">{r.text}</p></div>)}
  <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]" onSubmit={async e=>{e.preventDefault(); await fetch("/api/reviews",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:id,...form})}); setReviews([{...form,createdAt:""},...reviews]); setForm({name:"",stars:5,text:""});}}>
  <input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Your name" className="h-11 rounded-xl border px-3"/>
  <select value={form.stars} onChange={e=>setForm({...form,stars:+e.target.value})} className="h-11 rounded-xl border px-3">{[5,4,3,2,1].map(s=><option key={s} value={s}>{s} stars</option>)}</select>
  <textarea required value={form.text} onChange={e=>setForm({...form,text:e.target.value})} placeholder="Write your review…" className="rounded-xl border px-3 py-2 sm:col-span-2"/><Button className="sm:col-span-2">Post review</Button></form></section>
  {related.length>0&&<section className="mt-6"><h2 className="font-black text-lg">Related products</h2><div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">{related.map(r=><Link key={r.id} href={`/product/${r.id}`} className="bg-white rounded-2xl border overflow-hidden"><img src={r.imageUrl} alt={r.name} loading="lazy" className="aspect-square w-full object-cover"/><div className="p-3"><p className="text-sm font-semibold line-clamp-2">{r.name}</p><p className="font-black mt-1">{money(r.priceCents)}</p></div></Link>)}</div></section>}
 </div>;
}
