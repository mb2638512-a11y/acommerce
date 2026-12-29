"use client"; import { useEffect, useMemo, useState } from "react"; import Link from "next/link"; import { motion } from "motion/react";
import { Search, SlidersHorizontal, Star, ShoppingCart, Heart, X, BadgePercent, Flame, TrendingUp, Clock, ShieldCheck, Truck, RotateCcw, PackageSearch } from "lucide-react";
import { Button } from "@/components/ui/button"; import { useStore } from "@/components/store"; import { money } from "@/lib/utils";
export default function Home(){
 const [products,setProducts]=useState<any[]>([]); const [loading,setLoading]=useState(true); const [total,setTotal]=useState(0); const [loadingMore,setLoadingMore]=useState(false); const [nextOffset,setNextOffset]=useState(48); const [hasMore,setHasMore]=useState(false); const [cats,setCats]=useState<string[]>([]); const [allCats,setAllCats]=useState(0);
 const [q,setQ]=useState(""); const [suggest,setSuggest]=useState<any[]>([]); const [showSug,setShowSug]=useState(false);
 const [feed,setFeed]=useState("foryou"); const [recent,setRecent]=useState<string[]>([]);
 const [refreshTick,setRefreshTick]=useState(0); const [syncedAt,setSyncedAt]=useState(""); const [cat,setCat]=useState(""); const [catId,setCatId]=useState(""); const [catQ,setCatQ]=useState(""); const [catList,setCatList]=useState<any[]>([]); const [sort,setSort]=useState("featured"); const [max,setMax]=useState(0); const [minRating,setMinRating]=useState(0); const [open,setOpen]=useState(false); const [email,setEmail]=useState(""); const [msg,setMsg]=useState("");
 const {add,wish,toggleWish}=useStore();
 useEffect(()=>{ const t=setTimeout(()=>{ fetch(`/api/products?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}&categoryId=${catId}&sort=${sort}&maxPrice=${max}&minRating=${minRating}&limit=48&offset=0`).then(r=>r.json()).then(d=>{setProducts(d.products||[]);setTotal(d.total||0);setNextOffset(d.nextOffset??48);setHasMore(!!d.hasMore);setCats(d.categories||[]);setAllCats(d.allCategories||0);setSyncedAt(d.syncedAt||"");setLoading(false);}).catch(()=>setLoading(false)); },250); return ()=>clearTimeout(t); },[q,cat,catId,sort,max,minRating,refreshTick]);
 useEffect(()=>{ try{setRecent(JSON.parse(localStorage.getItem("museshop-recent")||"[]"))}catch{} },[]);
 useEffect(()=>{ const tick=()=>{ if(!document.hidden) setRefreshTick(v=>v+1); };
  const id=setInterval(tick,60_000);
  const onVis=()=>{ if(!document.hidden) setRefreshTick(v=>v+1); };
  document.addEventListener("visibilitychange",onVis);
  return ()=>{clearInterval(id);document.removeEventListener("visibilitychange",onVis);}; },[]);
 useEffect(()=>{ if(q.trim().length<2){setSuggest([]);return;}
  const t=setTimeout(()=>{ fetch(`/api/products?q=${encodeURIComponent(q)}&limit=6&offset=0`).then(r=>r.json()).then(d=>setSuggest(d.products||[])).catch(()=>{}); },180);
  return ()=>clearTimeout(t); },[q]);
 const saveRecent=(v:string)=>{ const t=v.trim(); if(!t)return;
  const next=[t,...recent.filter(x=>x.toLowerCase()!==t.toLowerCase())].slice(0,6);
  setRecent(next); try{localStorage.setItem("museshop-recent",JSON.stringify(next))}catch{} };
 const pickFeed=(f:string)=>{ setFeed(f); setSort(f==="foryou"?"featured":f); };
 const chips=useMemo(()=>[cat&&`Category: ${cat}`,max&&`Under $${max}`,minRating&&`${minRating}★ & up`,sort!=="featured"&&`Sort: ${sort}`].filter(Boolean),[cat,max,minRating,sort]);
 return <div>
  <section className="mt-3 rounded-3xl grad text-white p-6 sm:p-10 overflow-hidden relative">
   <p className="text-xs font-black uppercase tracking-widest text-white/80">Worldwide delivery · Free shipping</p>
   <h1 className="mt-2 text-3xl sm:text-5xl font-black leading-tight max-w-2xl">Quality products, honest prices, delivered to your door.</h1>
   <p className="mt-3 text-sm sm:text-base text-white/85 max-w-xl">Shop trending finds with secure prepaid payment, order tracking on every parcel, and a clear refund policy.</p>
   <div className="mt-5 flex flex-wrap gap-2 text-xs font-bold">
    <span className="inline-flex items-center gap-1.5 bg-white/15 rounded-full px-3 py-1.5"><ShieldCheck size={14}/>Secure payment</span>
    <span className="inline-flex items-center gap-1.5 bg-white/15 rounded-full px-3 py-1.5"><Truck size={14}/>Free delivery</span>
    <span className="inline-flex items-center gap-1.5 bg-white/15 rounded-full px-3 py-1.5"><PackageSearch size={14}/>Live tracking</span>
    <span className="inline-flex items-center gap-1.5 bg-white/15 rounded-full px-3 py-1.5"><RotateCcw size={14}/>Refund policy</span>
   </div>
  </section>
  <section className="mt-4">
   <div className="flex gap-2">
    <div className="relative flex-1"><label className="flex items-center gap-2 bg-white rounded-full px-4 h-11 text-zinc-800 border border-violet-100"><Search size={18} className="text-violet-600"/><input value={q} onChange={e=>{setQ(e.target.value);setShowSug(true);}} onFocus={()=>setShowSug(true)} onBlur={()=>setTimeout(()=>setShowSug(false),180)} onKeyDown={e=>{if(e.key==="Enter"){saveRecent(q);setShowSug(false);}}} placeholder="Search products, brands and deals…" className="w-full outline-none text-sm bg-transparent"/></label>
    {showSug&&suggest.length>0&&<div className="absolute left-0 right-0 top-12 z-30 bg-white text-zinc-800 rounded-2xl shadow-2xl border border-violet-50 overflow-hidden">
     {suggest.map((p:any)=><Link key={p.id} href={`/product/${p.id}`} className="flex items-center gap-3 px-3 py-2 hover:bg-violet-50">
      <img src={p.imageUrl} alt="" className="w-10 h-10 rounded-xl object-cover bg-zinc-50"/>
      <span className="flex-1 text-sm font-medium line-clamp-1">{p.name}</span><b className="text-sm">{money(p.priceCents)}</b></Link>)}
     <button className="w-full px-3 py-2 text-left text-xs font-bold text-violet-700 hover:bg-violet-50" onClick={()=>{saveRecent(q);setShowSug(false);}}>See all results for “{q}”</button></div>}</div>
    <button onClick={()=>setOpen(true)} className="h-11 px-4 rounded-full bg-zinc-900 text-white text-sm font-semibold inline-flex items-center gap-2"><SlidersHorizontal size={16}/>Filters{chips.length>0&&<span className="bg-white text-zinc-900 rounded-full px-1.5 text-xs">{chips.length}</span>}</button>
   </div>
  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs"><span className="inline-flex items-center gap-1 font-bold"><TrendingUp size={13}/>Trending:</span>
    {["hoodie","t-shirt","mug","watch","bag","phone"].map(t=><button key={t} onClick={()=>{setQ(t);saveRecent(t);}} className="rounded-full bg-white border border-violet-100 hover:bg-violet-50 px-3 py-1 font-semibold">{t}</button>)}
    {recent.map(t=><button key={t} onClick={()=>setQ(t)} className="rounded-full bg-violet-50 px-3 py-1 inline-flex items-center gap-1"><Clock size={11}/>{t}</button>)}</div>
  </section>
  <div className="mt-5 flex items-center gap-2 overflow-x-auto no-scrollbar">
   {[["foryou","For You"],["trending","Trending Now"],["deals","Deals"]].map(([f,label])=>
   <button key={f} onClick={()=>pickFeed(f)} className={`shrink-0 rounded-full px-4 h-10 text-sm font-black border inline-flex items-center gap-1.5 ${feed===f?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`}>
   {f==="trending"&&<Flame size={15} className="text-rose-500"/>}{f==="deals"&&<BadgePercent size={15} className="text-emerald-600"/>}{label}</button>)}
   <span className="ml-auto hidden sm:block text-xs text-zinc-400">Live catalog · auto-updates every 60s{syncedAt?` · ${new Date(syncedAt).toLocaleTimeString()}`:""}</span></div>
  {chips.length>0&&<div className="mt-3 flex gap-2 flex-wrap">{chips.map((c:any)=><span key={c} className="text-xs bg-violet-100 text-violet-800 rounded-full px-3 py-1 font-semibold">{c}</span>)}<button className="text-xs underline" onClick={()=>{setCat("");setCatId("");setMax(0);setMinRating(0);setSort("featured");}}>Clear all</button></div>}
  <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar pb-1">{["",...cats].map(c=><button key={c||"all"} onClick={()=>{setCat(c);setCatId("");}} className={`shrink-0 rounded-full px-4 h-9 text-sm font-semibold border ${cat===c?"grad text-white border-transparent":"bg-white border-violet-100"}`}>{c||"All"}</button>)}</div>
  <p className="mt-3 text-sm text-zinc-500">Showing {products.length} of {total.toLocaleString()} products</p>
  <section className="mt-2 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
   {products.map((p,i)=><motion.article key={p.id} initial={{opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{delay:Math.min(i*0.02,0.4)}} className="bg-white rounded-3xl border border-violet-50 shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition overflow-hidden">
    <Link href={`/product/${p.id}`} className="relative block aspect-square bg-zinc-50"><img src={p.imageUrl} alt={p.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover"/>
    {p.compareAtCents>p.priceCents&&<span className="absolute top-2 left-2 grad text-white text-[11px] font-bold rounded-full px-2 py-0.5">-{Math.round((1-p.priceCents/p.compareAtCents)*100)}%</span>}</Link>
    <div className="p-3 sm:p-4"><p className="text-[11px] uppercase tracking-wide text-violet-600 font-bold">{p.category}</p>
    <Link href={`/product/${p.id}`} className="font-semibold text-sm leading-snug line-clamp-2 min-h-10">{p.name}</Link>
    <p className="mt-1 flex items-center gap-1 text-xs text-amber-500 font-bold"><Star size={13} fill="currentColor"/>{p.rating}<span className="text-zinc-400 font-normal">{p.soldCount?`· ${Number(p.soldCount).toLocaleString()} sold`:""}</span></p>
    <div className="mt-2 flex items-baseline gap-2"><span className="text-lg font-black">{money(p.priceCents)}</span>{p.compareAtCents>p.priceCents&&<s className="text-xs text-zinc-400">{money(p.compareAtCents)}</s>}</div>
    <div className="mt-3 flex gap-2"><Button size="sm" className="flex-1" onClick={()=>add(p,1,true)}><ShoppingCart size={14}/>Add</Button>
    <button aria-label="Wishlist" onClick={()=>toggleWish(p.id)} className="h-8 w-9 grid place-items-center rounded-full border border-violet-100"><Heart size={16} className={wish.includes(p.id)?"text-pink-600":"text-zinc-400"} fill={wish.includes(p.id)?"currentColor":"none"}/></button></div></div>
   </motion.article>)}
  </section>
  {hasMore&&<div className="mt-8 text-center"><Button size="lg" variant="outline" disabled={loadingMore} onClick={async()=>{setLoadingMore(true); const d=await (await fetch(`/api/products?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}&categoryId=${catId}&sort=${sort}&maxPrice=${max}&minRating=${minRating}&limit=48&offset=${nextOffset}&categoryId=${catId}`)).json(); setProducts(p=>{const ids=new Set(p.map((x:any)=>x.id)); return [...p,...(d.products||[]).filter((x:any)=>!ids.has(x.id))];}); setTotal(d.total); setNextOffset(d.nextOffset??nextOffset+48); setHasMore(!!d.hasMore); setLoadingMore(false);}}>{loadingMore?"Loading…":`Load more (${(total-products.length).toLocaleString()} left)`}</Button></div>}
  {loading&&products.length===0&&<div className="mt-2 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5" aria-label="Loading products">
   {Array.from({length:8}).map((_,i)=><div key={i} className="bg-white rounded-3xl border border-violet-50 overflow-hidden animate-pulse">
    <div className="aspect-square bg-zinc-100"/><div className="p-4 space-y-2"><div className="h-3 w-1/3 bg-zinc-100 rounded"/><div className="h-4 w-full bg-zinc-100 rounded"/><div className="h-4 w-2/3 bg-zinc-100 rounded"/><div className="h-8 w-full bg-zinc-100 rounded-full"/></div></div>)}
  </div>}
  {!loading&&products.length===0&&<div className="py-16 text-center">
   <PackageSearch className="mx-auto text-zinc-300" size={48}/>
   <p className="mt-3 font-black text-lg">No products found</p>
   <p className="text-sm text-zinc-500 mt-1">Try a different search or clear your filters.</p>
   <Button className="mt-4" variant="outline" onClick={()=>{setQ("");setCat("");setCatId("");setMax(0);setMinRating(0);setSort("featured");}}>Clear search & filters</Button></div>}
  <section className="mt-10 rounded-3xl bg-zinc-900 text-white p-6 sm:p-8"><h2 className="text-xl font-black">Get offers first</h2><p className="text-sm text-white/70 mt-1">Join the Museshop newsletter for deals and new arrivals.</p>
   <form className="mt-4 flex gap-2 max-w-md" onSubmit={async e=>{e.preventDefault(); const r=await fetch("/api/newsletter",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email})}); setMsg(r.ok?"Subscribed. Welcome to Museshop!":"Enter a valid email.");}}>
   <input value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@email.com" className="flex-1 h-11 rounded-full px-4 text-zinc-900 outline-none text-sm"/><Button type="submit">Join</Button></form>{msg&&<p className="mt-2 text-sm">{msg}</p>}</section>
  {open&&<div className="fixed inset-0 z-50 bg-black/40" onClick={()=>setOpen(false)}><motion.aside initial={{x:320}} animate={{x:0}} onClick={e=>e.stopPropagation()} className="absolute right-0 top-0 h-full w-[86%] max-w-sm bg-white p-5 overflow-y-auto rounded-l-3xl">
   <div className="flex items-center justify-between"><h2 className="text-lg font-black">Filters</h2><button onClick={()=>setOpen(false)} aria-label="Close"><X/></button></div>
   <h3 className="mt-5 font-bold text-sm">Category {allCats?`(${allCats.toLocaleString()} categories)`:"(5,900 categories)"}</h3><div className="mt-2 flex flex-wrap gap-2">{["",...cats].map(c=><button key={c||"all"} onClick={()=>{setCat(c);setCatId("");}} className={`rounded-full px-3 h-8 text-xs font-semibold border ${cat===c&&!catId?"grad text-white border-transparent":"border-violet-100"}`}>{c||"All"}</button>)}</div>
   <input value={catQ} onChange={async e=>{const v=e.target.value; setCatQ(v); const d=await (await fetch(`/api/categories?q=${encodeURIComponent(v)}&limit=50`)).json().catch(()=>({})); setCatList(d.categories||[]); if(d.allCategories)setAllCats(d.allCategories);}} placeholder="Search all 5,900 categories…" className="mt-3 w-full h-10 rounded-xl border px-3 text-sm"/>
   {catList.length>0&&<div className="mt-2 max-h-56 overflow-y-auto grid gap-1">{catList.map((c:any)=><button key={c.id} onClick={()=>{setCat(c.name);setCatId(c.id);setOpen(false);}} className="text-left text-sm rounded-lg px-3 py-2 hover:bg-violet-50 border border-violet-50">{c.name}</button>)}</div>}
   <h3 className="mt-6 font-bold text-sm">Max price {max?`$${max}`:""}</h3><input type="range" min={0} max={2000} step={10} value={max} onChange={e=>setMax(+e.target.value)} className="w-full accent-violet-600"/>
   <h3 className="mt-6 font-bold text-sm">Minimum rating</h3>
   <div className="mt-2 flex gap-2">{[0,4,4.5].map(r=><button key={r} onClick={()=>setMinRating(r)} className={`rounded-full px-3 h-8 text-xs font-semibold border ${minRating===r?"grad text-white border-transparent":"border-violet-100"}`}>{r?`${r}★ & up`:"Any"}</button>)}</div>
   <h3 className="mt-6 font-bold text-sm">Sort</h3><select value={sort} onChange={e=>setSort(e.target.value)} className="mt-2 w-full h-11 rounded-xl border px-3"><option value="featured">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="rating">Top rated</option><option value="trending">Most sold</option><option value="deals">Deals first</option></select>
   <p className="mt-6 text-xs text-zinc-500">Fresh products and categories update automatically throughout the day.</p>
   <Button className="mt-6 w-full" size="lg" onClick={()=>setOpen(false)}>Show {total.toLocaleString()} products</Button>
  </motion.aside></div>}
 </div>;
}
