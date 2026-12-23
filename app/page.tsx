"use client"; import { useEffect, useMemo, useState } from "react"; import Link from "next/link"; import { motion } from "motion/react";
import { Search, SlidersHorizontal, Star, ShoppingCart, Heart, X, Truck, ShieldCheck, BadgePercent } from "lucide-react";
import { Button } from "@/components/ui/button"; import { useStore } from "@/components/store"; import { money } from "@/lib/utils";
export default function Home(){
 const [products,setProducts]=useState<any[]>([]); const [loading,setLoading]=useState(true); const [total,setTotal]=useState(0); const [loadingMore,setLoadingMore]=useState(false); const [cats,setCats]=useState<string[]>([]); const [allCats,setAllCats]=useState(0);
 const [q,setQ]=useState(""); const [cat,setCat]=useState(""); const [sort,setSort]=useState("featured"); const [max,setMax]=useState(0); const [open,setOpen]=useState(false); const [email,setEmail]=useState(""); const [msg,setMsg]=useState("");
 const {add,wish,toggleWish}=useStore();
 useEffect(()=>{ const t=setTimeout(()=>{ fetch(`/api/products?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}&sort=${sort}&maxPrice=${max}&limit=48&offset=0`).then(r=>r.json()).then(d=>{setProducts(d.products||[]);setTotal(d.total||0);setCats(d.categories||[]);setAllCats(d.allCategories||0);setLoading(false);}).catch(()=>setLoading(false)); },250); return ()=>clearTimeout(t); },[q,cat,sort,max]);
 const chips=useMemo(()=>[cat&&`Category: ${cat}`,max&&`Under $${max}`,sort!=="featured"&&`Sort: ${sort}`].filter(Boolean),[cat,max,sort]);
 return <div>
  <section className="mt-3 rounded-3xl grad text-white px-5 py-6 sm:px-8 sm:py-8 shadow-xl shadow-fuchsia-500/20">
   <motion.h1 initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} className="text-2xl sm:text-4xl font-black">Shop Smart. Live Better.</motion.h1>
   <p className="mt-1 text-white/85 text-sm sm:text-base">Quality products · Honest prices · Cash on Delivery</p>
   <div className="mt-4 flex gap-2">
    <label className="flex-1 flex items-center gap-2 bg-white rounded-full px-4 h-11 text-zinc-800 shadow"><Search size={18} className="text-violet-600"/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search Museshop…" className="w-full outline-none text-sm bg-transparent"/></label>
    <button onClick={()=>setOpen(true)} className="h-11 px-4 rounded-full bg-zinc-900 text-white text-sm font-semibold inline-flex items-center gap-2"><SlidersHorizontal size={16}/>Filters{chips.length>0&&<span className="bg-white text-zinc-900 rounded-full px-1.5 text-xs">{chips.length}</span>}</button>
   </div>
   <div className="mt-3 flex flex-wrap gap-4 text-xs text-white/90"><span className="inline-flex gap-1 items-center"><Truck size={14}/>Fast delivery</span><span className="inline-flex gap-1 items-center"><ShieldCheck size={14}/>Buyer protection</span><span className="inline-flex gap-1 items-center"><BadgePercent size={14}/>{allCats.toLocaleString()} categories</span></div>
  </section>
  {chips.length>0&&<div className="mt-3 flex gap-2 flex-wrap">{chips.map((c:any)=><span key={c} className="text-xs bg-violet-100 text-violet-800 rounded-full px-3 py-1 font-semibold">{c}</span>)}<button className="text-xs underline" onClick={()=>{setCat("");setMax(0);setSort("featured");}}>Clear all</button></div>}
  <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar pb-1">{["",...cats].map(c=><button key={c||"all"} onClick={()=>setCat(c)} className={`shrink-0 rounded-full px-4 h-9 text-sm font-semibold border ${cat===c?"grad text-white border-transparent":"bg-white border-violet-100"}`}>{c||"All"}</button>)}</div>
  <p className="mt-3 text-sm text-zinc-500">Showing {products.length} of {total.toLocaleString()} products</p>
  <section className="mt-2 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
   {products.map((p,i)=><motion.article key={p.id} initial={{opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{delay:Math.min(i*0.02,0.4)}} className="bg-white rounded-3xl border border-violet-50 shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition overflow-hidden">
    <Link href={`/product/${p.id}`} className="relative block aspect-square bg-zinc-50"><img src={p.imageUrl} alt={p.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover"/>
    {p.compareAtCents>p.priceCents&&<span className="absolute top-2 left-2 grad text-white text-[11px] font-bold rounded-full px-2 py-0.5">-{Math.round((1-p.priceCents/p.compareAtCents)*100)}%</span>}</Link>
    <div className="p-3 sm:p-4"><p className="text-[11px] uppercase tracking-wide text-violet-600 font-bold">{p.category}</p>
    <Link href={`/product/${p.id}`} className="font-semibold text-sm leading-snug line-clamp-2 min-h-10">{p.name}</Link>
    <p className="mt-1 flex items-center gap-1 text-xs text-amber-500 font-bold"><Star size={13} fill="currentColor"/>{p.rating}<span className="text-zinc-400 font-normal">· {p.stock} in stock</span></p>
    <div className="mt-2 flex items-baseline gap-2"><span className="text-lg font-black">{money(p.priceCents)}</span>{p.compareAtCents>p.priceCents&&<s className="text-xs text-zinc-400">{money(p.compareAtCents)}</s>}</div>
    <div className="mt-3 flex gap-2"><Button size="sm" className="flex-1" onClick={()=>add(p)}><ShoppingCart size={14}/>Add</Button>
    <button aria-label="Wishlist" onClick={()=>toggleWish(p.id)} className="h-8 w-9 grid place-items-center rounded-full border border-violet-100"><Heart size={16} className={wish.includes(p.id)?"text-pink-600":"text-zinc-400"} fill={wish.includes(p.id)?"currentColor":"none"}/></button></div></div>
   </motion.article>)}
  </section>
  {products.length<total&&<div className="mt-8 text-center"><Button size="lg" variant="outline" disabled={loadingMore} onClick={async()=>{setLoadingMore(true); const d=await (await fetch(`/api/products?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}&sort=${sort}&maxPrice=${max}&limit=48&offset=${products.length}`)).json(); setProducts(p=>[...p,...d.products]); setTotal(d.total); setLoadingMore(false);}}>{loadingMore?"Loading…":`Load more (${(total-products.length).toLocaleString()} left)`}</Button></div>}
  {products.length===0&&<p className="py-16 text-center text-zinc-500">{loading?"Loading live products from APIs…":"No products found. Try another search."}</p>}
  <section className="mt-10 rounded-3xl bg-zinc-900 text-white p-6 sm:p-8"><h2 className="text-xl font-black">Get offers first</h2><p className="text-sm text-white/70 mt-1">Join the Museshop newsletter for deals and new arrivals.</p>
   <form className="mt-4 flex gap-2 max-w-md" onSubmit={async e=>{e.preventDefault(); const r=await fetch("/api/newsletter",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email})}); setMsg(r.ok?"Subscribed. Welcome to Museshop!":"Enter a valid email.");}}>
   <input value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@email.com" className="flex-1 h-11 rounded-full px-4 text-zinc-900 outline-none text-sm"/><Button type="submit">Join</Button></form>{msg&&<p className="mt-2 text-sm">{msg}</p>}</section>
  {open&&<div className="fixed inset-0 z-50 bg-black/40" onClick={()=>setOpen(false)}><motion.aside initial={{x:320}} animate={{x:0}} onClick={e=>e.stopPropagation()} className="absolute right-0 top-0 h-full w-[86%] max-w-sm bg-white p-5 overflow-y-auto rounded-l-3xl">
   <div className="flex items-center justify-between"><h2 className="text-lg font-black">Filters</h2><button onClick={()=>setOpen(false)} aria-label="Close"><X/></button></div>
   <h3 className="mt-5 font-bold text-sm">Category</h3><div className="mt-2 flex flex-wrap gap-2">{["",...cats].map(c=><button key={c||"all"} onClick={()=>setCat(c)} className={`rounded-full px-3 h-8 text-xs font-semibold border ${cat===c?"grad text-white border-transparent":"border-violet-100"}`}>{c||"All"}</button>)}</div>
   <h3 className="mt-6 font-bold text-sm">Max price {max?`$${max}`:""}</h3><input type="range" min={0} max={2000} step={10} value={max} onChange={e=>setMax(+e.target.value)} className="w-full accent-violet-600"/>
   <h3 className="mt-6 font-bold text-sm">Sort</h3><select value={sort} onChange={e=>setSort(e.target.value)} className="mt-2 w-full h-11 rounded-xl border px-3"><option value="featured">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="rating">Top rated</option></select>
   <p className="mt-6 text-xs text-zinc-500">Categories live API catalog se aati hain — products storage mein nahi, API se live hain.</p>
   <Button className="mt-6 w-full" size="lg" onClick={()=>setOpen(false)}>Show {total.toLocaleString()} products</Button>
  </motion.aside></div>}
 </div>;
}
