"use client"; import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, ChevronRight, ChevronDown, LayoutGrid, RefreshCw,
 Shirt, Truck, Home as HomeIcon, Smartphone, HeartPulse, Dumbbell, Baby, Car, Gem, ShoppingBag } from "lucide-react";
import { PageHead } from "@/components/page-head"; import { Button } from "@/components/ui/button";
import { thumb } from "@/lib/utils";

const catIcon=(n:string)=>{ const s=n.toLowerCase();
 if(/phone|electronic|computer|gadget/.test(s))return Smartphone;
 if(/fashion|cloth|apparel|shoe|bag/.test(s))return Shirt;
 if(/home|garden|kitchen|furniture/.test(s))return HomeIcon;
 if(/beauty|health/.test(s))return HeartPulse;
 if(/sport|outdoor/.test(s))return Dumbbell;
 if(/toy|baby|kid/.test(s))return Baby;
 if(/auto|car/.test(s))return Car;
 if(/jewel|watch/.test(s))return Gem;
 return ShoppingBag; };
const shopHref=(c:any)=>`/category?name=${encodeURIComponent(c.name)}&id=${encodeURIComponent(c.id)}`;

// Categories page: top categories grid, tap par subcategories khulti hain,
// search se saari (gehri) categories, neeche auto-load list. Products par
// tap seedha homepage feed us category ke sath khulta hai.
export default function Categories(){
 const [top,setTop]=useState<any[]>([]); const [loadingTop,setLoadingTop]=useState(true);
 const [openId,setOpenId]=useState(""); const [subs,setSubs]=useState<Record<string,any[]>>({});
 const [subBusy,setSubBusy]=useState("");
 const [q,setQ]=useState(""); const [list,setList]=useState<any[]>([]);
 const [loading,setLoading]=useState(false); const [loadingMore,setLoadingMore]=useState(false);
 const [err,setErr]=useState(false); const [syncing,setSyncing]=useState(false);
 const [catImages,setCatImages]=useState<Record<string,string>>({});
 const offsetRef=useRef(0); const hasMoreRef=useRef(false); const busyRef=useRef(false);
 const keyRef=useRef(""); const sentinelRef=useRef<HTMLDivElement>(null);

 // Category card ki asal tasveer home data se (asal product image);
 // na mile to icon — stock/jhooti image kabhi nahi.
 useEffect(()=>{ fetch("/api/home").then(r=>r.json()).then(d=>{
   const map:Record<string,string>={};
   (d.categories||[]).forEach((c:any)=>{ if(c.imageUrl) map[String(c.name).toLowerCase()]=c.imageUrl; });
   (d.flash||[]).forEach((p:any)=>{ if(p.imageUrl&&p.category)
     map[String(p.category).toLowerCase()]??=p.imageUrl; });
   setCatImages(map); }).catch(()=>{}); },[]);
 useEffect(()=>{ fetch("/api/categories?parent=0&limit=60").then(r=>r.json()).then(d=>{
   setTop(d.categories||[]); setSyncing(!!d.syncing); }).catch(()=>setErr(true))
   .finally(()=>setLoadingTop(false)); },[]);

 const toggle=async(c:any)=>{
  if(openId===c.id){ setOpenId(""); return; }
  setOpenId(c.id);
  if(subs[c.id]) return;
  setSubBusy(c.id);
  try{ const d=await (await fetch(`/api/categories?parent=${encodeURIComponent(c.id)}&limit=100`)).json();
   setSubs(s=>({...s,[c.id]:d.categories||[]}));
  }catch{ setSubs(s=>({...s,[c.id]:[]})); }
  setSubBusy("");
 };

 const loadList=useCallback(async(append:boolean,query:string)=>{
  const key=query; keyRef.current=key;
  if(busyRef.current&&append) return; busyRef.current=true;
  if(append) setLoadingMore(true); else setLoading(true);
  try{
   const off=append?offsetRef.current:0;
   const d=await (await fetch(
    `/api/categories?q=${encodeURIComponent(query)}&limit=60&offset=${off}`)).json();
   if(keyRef.current!==key) return;
   const incoming=d.categories||[];
   setList(prev=>{ if(!append) return incoming;
     const ids=new Set(prev.map((x:any)=>x.id));
     return [...prev,...incoming.filter((x:any)=>!ids.has(x.id))]; });
   offsetRef.current=off+incoming.length;
   hasMoreRef.current=!!d.hasMore; setSyncing(!!d.syncing); setErr(false);
  }catch{ if(keyRef.current===key&&!append) setErr(true); }
  finally{ busyRef.current=false; setLoading(false); setLoadingMore(false); }
 },[]);
 useEffect(()=>{ const t=setTimeout(()=>{ offsetRef.current=0;
   loadList(false,q.trim()); },q.trim()?300:0);
  return ()=>clearTimeout(t); },[q,loadList]);
 useEffect(()=>{ const el=sentinelRef.current; if(!el) return;
  const ob=new IntersectionObserver(es=>{
   if(es.some(e=>e.isIntersecting)&&hasMoreRef.current) loadList(true,q.trim()); },
   {rootMargin:"900px 0px"});
  ob.observe(el); return ()=>ob.disconnect();
 },[loadList,list.length,q]);

 return <div className="pb-4">
  <PageHead title="Categories"
   sub="Every category syncs live. Tap one to see its products."/>
  <Link href="/free-delivery" className="mt-3 flex items-center gap-3 bg-emerald-50 border border-emerald-100 rounded-3xl p-4">
   <span className="w-12 h-12 rounded-full bg-emerald-600 text-white grid place-items-center shrink-0"><Truck size={22}/></span>
   <span className="min-w-0"><span className="block font-black">Free Delivery</span>
   <span className="block text-xs text-zinc-500">Only products with verified free shipping to your country</span></span>
   <ChevronRight size={18} className="ml-auto text-zinc-400 shrink-0"/></Link>
  <label className="mt-4 flex items-center gap-2 bg-white rounded-full pl-4 pr-4 h-11 border-2 border-violet-500/70">
   <Search size={18} className="text-violet-600 shrink-0"/>
   <input value={q} onChange={e=>setQ(e.target.value)}
    placeholder="Search all categories…"
    className="w-full outline-none text-sm bg-transparent min-w-0"/>
  </label>
  {syncing&&<p className="mt-2 text-xs font-semibold text-zinc-500">
   Categories are still syncing — more will appear automatically.</p>}

  {!q.trim()&&<section className="mt-5">
   <h2 className="font-black text-base flex items-center gap-1.5">
    <LayoutGrid size={18} className="text-violet-600"/>Top categories</h2>
   {loadingTop?<div className="mt-3 grid grid-cols-4 sm:grid-cols-6 gap-3" aria-label="Loading categories">
     {Array.from({length:12}).map((_,i)=><div key={i} className="animate-pulse text-center">
      <div className="mx-auto w-14 h-14 rounded-full bg-zinc-100"/>
      <div className="mt-2 h-3 bg-zinc-100 rounded"/></div>)}
    </div>
   :top.length===0?<p className="mt-3 text-sm text-zinc-500">
     Categories are syncing. Please check again in a moment.</p>
   :<div className="mt-3 grid grid-cols-4 sm:grid-cols-6 gap-3">
     {top.map((c:any)=>{ const Icon=catIcon(c.name); const open=openId===c.id;
      const img=catImages[String(c.name).toLowerCase()];
      return <div key={c.id} className="min-w-0">
       <button onClick={()=>toggle(c)} aria-expanded={open}
        className="w-full text-center">
        {img?<span className={`relative mx-auto block w-full aspect-square max-w-[76px] rounded-2xl overflow-hidden border shadow-sm ${
            open?"border-violet-500 ring-2 ring-violet-300":"border-violet-100"}`}>
           <img src={thumb(img,200,65)} alt="" loading="lazy" decoding="async"
            className="absolute inset-0 w-full h-full object-cover"/></span>
         :<span className={`mx-auto w-14 h-14 rounded-full border grid place-items-center shadow-sm ${
          open?"grad text-white border-transparent":"bg-white border-violet-100 text-violet-600"}`}>
         <Icon size={23}/></span>}
        <span className="block mt-1.5 text-[10px] sm:text-[11px] font-bold leading-tight line-clamp-2">
         {c.name}</span>
        <ChevronDown size={13} className={`mx-auto mt-0.5 text-zinc-400 transition ${open?"rotate-180":""}`}/>
       </button>
      </div>; })}
    </div>}
   {openId&&(()=>{ const c=top.find((x:any)=>x.id===openId); if(!c) return null;
    const children=subs[openId];
    return <div className="mt-4 bg-white rounded-3xl border border-violet-100 p-4">
     <div className="flex items-center gap-2 flex-wrap">
      <h3 className="font-black">{c.name}</h3>
      <Link href={shopHref(c)}
       className="ml-auto text-xs font-black text-violet-700 inline-flex items-center">
       Shop all <ChevronRight size={13}/></Link>
     </div>
     {subBusy===openId||children===undefined
      ?<div className="mt-3 flex gap-2 flex-wrap" aria-label="Loading subcategories">
        {Array.from({length:6}).map((_,i)=><span key={i}
         className="h-8 w-24 rounded-full bg-zinc-100 animate-pulse"/>)}</div>
      :children.length===0
       ?<p className="mt-2 text-sm text-zinc-500">
         No subcategories synced yet — shop the full category above.</p>
       :<div className="mt-3 flex gap-2 flex-wrap">
         {children.map((s:any)=><Link key={s.id} href={shopHref(s)}
           className="rounded-full border border-violet-100 bg-violet-50/60 px-3.5 h-9 inline-flex items-center text-xs font-bold hover:bg-violet-100">
           {s.name}</Link>)}
        </div>}
    </div>; })()}
  </section>}

  <section className="mt-6">
   <h2 className="font-black text-base">
    {q.trim()?`Categories matching “${q.trim()}”`:"All categories"}</h2>
   {loading&&list.length===0
    ?<div className="mt-3 grid gap-2" aria-label="Loading categories">
      {Array.from({length:8}).map((_,i)=><div key={i}
       className="h-12 rounded-2xl bg-white border border-violet-50 animate-pulse"/>)}
     </div>
    :err&&list.length===0?<div className="mt-3">
      <p className="mb-3 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1.5">
       <RefreshCw size={12} className="animate-spin"/>Slow connection — categories loading automatically…</p>
      <div className="grid gap-2" aria-label="Loading categories">
       {Array.from({length:8}).map((_,i)=><div key={i}
        className="h-12 rounded-2xl bg-white border border-violet-50 animate-pulse"/>)}
      </div></div>
    :list.length===0?<p className="mt-3 text-sm text-zinc-500">
      No category matches that search yet.</p>
    :<div className="mt-3 grid sm:grid-cols-2 gap-2">
      {list.map((c:any)=>{ const Icon=catIcon(c.name);
       return <Link key={c.id} href={shopHref(c)}
        className="flex items-center gap-3 bg-white rounded-2xl border border-violet-50 px-3.5 py-3 min-w-0 hover:border-violet-200">
        {catImages[String(c.name).toLowerCase()]
         ?<img src={thumb(catImages[String(c.name).toLowerCase()],160,65)} alt=""
           loading="lazy" decoding="async"
           className="w-10 h-10 shrink-0 rounded-xl object-cover bg-zinc-50"/>
         :<span className="w-10 h-10 shrink-0 rounded-xl bg-violet-50 text-violet-600 grid place-items-center">
         <Icon size={19}/></span>}
        <span className="flex-1 min-w-0">
         <span className="block text-sm font-bold truncate">{c.name}</span>
         <span className="block text-[11px] text-zinc-500">
          {(c.depth??0)>0?"Subcategory":"Top category"}</span></span>
        <ChevronRight size={16} className="text-zinc-300 shrink-0"/></Link>; })}
     </div>}
   <div ref={sentinelRef} aria-live="polite">
    {loadingMore&&<div className="mt-3 grid gap-2">
     {Array.from({length:4}).map((_,i)=><div key={i}
      className="h-12 rounded-2xl bg-white border border-violet-50 animate-pulse"/>)}</div>}
   </div>
  </section>
 </div>;
}
