"use client"; import { useCallback, useEffect, useRef, useState } from "react";
import { Zap, TicketPercent, Check, PackageSearch, RefreshCw, Search, X, LayoutGrid } from "lucide-react";
import { useStore } from "@/components/store"; import { PageHead } from "@/components/page-head";
import { ProductCard, ProductGridSkeleton, uniqProducts } from "@/components/product-card";
import { Button } from "@/components/ui/button";

// Discount/Flash Sale ka alag page: sirf asal discount (supplier ki purani
// qeemat sale se zyada ho tabhi), bands, category, sort, infinite auto-load.
const BANDS=[{v:1,label:"All deals"},{v:30,label:"30%+ off"},{v:50,label:"50%+ off"},{v:70,label:"70%+ off"}];
const SORTS=[["discount","Biggest discount"],["price-asc","Price: low"],["price-desc","Price: high"],
 ["rating","Top rated"],["trending","Top sales"]] as const;

export default function Deals(){
 const {dataSaver}=useStore()||{};
 const PAGE=dataSaver?12:20;
 const [band,setBand]=useState(1); const [sort,setSort]=useState("discount");
 const [cat,setCat]=useState(""); const [cats,setCats]=useState<string[]>([]);
 const [q,setQ]=useState(""); const [input,setInput]=useState("");
 const [coupons,setCoupons]=useState<any[]>([]); const [collected,setCollected]=useState("");
 const [products,setProducts]=useState<any[]>([]); const [loading,setLoading]=useState(true);
 const [loadingMore,setLoadingMore]=useState(false); const [err,setErr]=useState(false);
 const [countdown,setCountdown]=useState("");
 const offsetRef=useRef(0); const hasMoreRef=useRef(false);
 const busyRef=useRef(false); const keyRef=useRef("");
 const sentinelRef=useRef<HTMLDivElement>(null);

 useEffect(()=>{ const upd=()=>{ const now=new Date(); const end=new Date(now);
   end.setHours(23,59,59,999); const ms=Math.max(0,end.getTime()-now.getTime());
   const h=Math.floor(ms/3.6e6),m=Math.floor(ms%3.6e6/6e4),s=Math.floor(ms%6e4/1e3);
   setCountdown(`${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`); };
  upd(); const id=setInterval(upd,1000); return ()=>clearInterval(id); },[]);
 useEffect(()=>{ fetch("/api/home").then(r=>r.json()).then(d=>{
   setCoupons(d.coupons||[]);
   // Shuruaat flash deals ki asal categories se, phir har loaded page se barhti hain.
   setCats([...new Set<string>((d.flash||[])
     .filter((x:any)=>x.compareAtCents>x.priceCents&&x.category&&x.category!=="Museshop")
     .map((x:any)=>x.category))]);
  }).catch(()=>{});
  try{ setCollected(localStorage.getItem("ms-coupon")||""); }catch{} },[]);

 const url=(offset:number)=>`/api/products?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}&sort=${sort}&minDiscount=${band}&limit=${PAGE}&offset=${offset}`;
 const load=useCallback(async(append:boolean)=>{
  const key=`${band}|${sort}|${cat}|${q}`; keyRef.current=key;
  if(busyRef.current&&append) return; busyRef.current=true;
  if(append) setLoadingMore(true); else { setLoading(true); setErr(false); }
  try{
   const ac=new AbortController(); const kill=setTimeout(()=>ac.abort(),12_000);
   const r=await fetch(url(append?offsetRef.current:0),{signal:ac.signal});
   clearTimeout(kill);
   if(!r.ok) throw new Error("load");
   const d=await r.json();
   if(keyRef.current!==key) return;
   const incoming=uniqProducts((d.products||[])
     .filter((p:any)=>p.compareAtCents>p.priceCents));
   setProducts(prev=>append
     ?uniqProducts([...prev,...incoming]):incoming);
   setCats(prev=>[...new Set([...prev,...incoming
     .map((x:any)=>x.category)
     .filter((c:string)=>c&&c!=="Museshop")])].sort());
   offsetRef.current=d.nextOffset??((append?offsetRef.current:0)+PAGE);
   hasMoreRef.current=!!d.hasMore;
  }catch{ if(keyRef.current===key&&!append){ setProducts([]); setErr(true); } }
  finally{ busyRef.current=false; setLoading(false); setLoadingMore(false); }
 },[band,sort,cat,q,PAGE]); // eslint-disable-line
 useEffect(()=>{ offsetRef.current=0; hasMoreRef.current=false; load(false); },[load]);
 useEffect(()=>{ const el=sentinelRef.current; if(!el) return;
  const ob=new IntersectionObserver(es=>{
   if(es.some(e=>e.isIntersecting)&&hasMoreRef.current) load(true); },
   {rootMargin:dataSaver?"500px 0px":"1400px 0px"});
  ob.observe(el); return ()=>ob.disconnect();
 },[load,products.length,dataSaver]);

 const collect=(code:string)=>{ setCollected(code);
  try{ localStorage.setItem("ms-coupon",code);
   navigator.clipboard?.writeText(code); }catch{} };
 const chip=(active:boolean)=>`shrink-0 rounded-full px-4 h-9 text-sm font-black border ${
   active?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`;

 return <div className="pb-4">
  <PageHead title="Flash Sale & Deals"
   sub="Real discounts only — prices checked live, free delivery on every order."/>
  <section className="mt-4 rounded-3xl bg-rose-600 text-white p-4 sm:p-5 flex items-center gap-3 flex-wrap">
   <span className="bg-white/20 rounded-2xl p-2.5"><Zap size={22} fill="currentColor"/></span>
   <div className="flex-1 min-w-[160px]">
    <p className="font-black text-lg leading-tight">Deals ending soon</p>
    <p className="text-sm text-white/85">New deals sync automatically through the day.</p>
   </div>
   <div className="text-center">
    <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">Ends in</p>
    <p className="bg-zinc-900 rounded-lg px-3 py-1 font-black tabular-nums">{countdown||"--:--:--"}</p>
   </div>
  </section>

  {coupons.length>0&&<section id="vouchers" className="mt-5 scroll-mt-32">
   <h2 className="font-black text-base flex items-center gap-1.5">
    <TicketPercent size={18} className="text-amber-600"/>Vouchers for you</h2>
   <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar pb-1">
    {[...new Map(coupons.map((c:any)=>[c.code,c])).values()].map((c:any)=>
     <div key={c.code} className="shrink-0 w-56 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-3 flex items-center gap-3">
      <div className="flex-1 min-w-0"><p className="font-black text-rose-600">{c.percent}% OFF</p>
       <p className="text-xs font-bold tracking-wide truncate">{c.code}</p>
       <p className="text-[11px] text-zinc-500">Apply at checkout</p></div>
      <button onClick={()=>collect(c.code)}
       className={`rounded-full px-3 h-8 text-xs font-black shrink-0 text-white ${collected===c.code?"bg-emerald-600":"grad"}`}>
       {collected===c.code?<span className="inline-flex items-center gap-1"><Check size={13}/>Collected</span>:"Collect"}</button>
     </div>)}
   </div></section>}

  <form className="mt-5 flex gap-2" onSubmit={e=>{e.preventDefault();setQ(input.trim());}}>
   <label className="flex-1 min-w-0 flex items-center gap-2 bg-white rounded-full pl-4 pr-2 h-11 border-2 border-rose-500/60">
    <Search size={18} className="text-rose-600 shrink-0"/>
    <input value={input} onChange={e=>setInput(e.target.value)}
     placeholder="Search deals — try earbuds, watch, shoes…"
     className="flex-1 min-w-0 outline-none text-sm bg-transparent"/>
    {(input||q)&&<button type="button" aria-label="Clear deal search"
     onClick={()=>{setInput("");setQ("");}} className="p-1 text-zinc-400"><X size={16}/></button>}
   </label>
   <button className="bg-rose-600 text-white text-sm font-black rounded-full h-11 px-5 shrink-0">
    Search deals</button>
  </form>
  {(q||cat||band>1)&&<p className="mt-3 text-xs font-semibold text-zinc-500 flex items-center gap-2 flex-wrap">
   Showing deals{q?<> for <b className="text-zinc-800">“{q}”</b></>:""}
   {cat?<> in <b className="text-zinc-800">{cat}</b></>:""}
   {band>1?<> at <b className="text-zinc-800">{band}%+ off</b></>:""}
   <button className="underline font-black text-violet-700"
    onClick={()=>{setQ("");setInput("");setCat("");setBand(1);}}>Clear all</button></p>}
  <h2 className="mt-5 font-black text-sm flex items-center gap-1.5">
   <LayoutGrid size={16} className="text-violet-600"/>Deal categories
   <span className="text-[11px] font-semibold text-zinc-400">
    only categories with real discounted products</span></h2>
  <div className="mt-2.5 flex gap-2 overflow-x-auto no-scrollbar" aria-label="Discount bands">
   {BANDS.map(b=><button key={b.v} onClick={()=>setBand(b.v)}
     className={chip(band===b.v)}>{b.label}</button>)}
  </div>
  {cats.length>0?<div className="mt-2.5 flex gap-2 overflow-x-auto no-scrollbar" aria-label="Deal categories">
   <button onClick={()=>setCat("")} className={chip(!cat)}>All deal categories</button>
   {cats.map(c=><button key={c} onClick={()=>setCat(cat===c?"":c)}
     className={chip(cat===c)}>{c}</button>)}
  </div>:<p className="mt-2.5 text-xs text-zinc-500">
   Deal categories appear here as discounted products load.</p>}
  <div className="mt-2.5 flex gap-2 overflow-x-auto no-scrollbar" aria-label="Sort deals">
   {SORTS.map(([v,label])=><button key={v} onClick={()=>setSort(v)}
     className={chip(sort===v)}>{label}</button>)}
  </div>

  <section className="mt-4">
   {loading&&products.length===0?<ProductGridSkeleton count={dataSaver?4:8}/>
   :err?<div className="py-16 text-center">
     <RefreshCw className="mx-auto text-zinc-300" size={44}/>
     <p className="mt-3 font-black text-lg">Deals could not load</p>
     <p className="text-sm text-zinc-500 mt-1">Check your connection and try again.</p>
     <Button className="mt-4" onClick={()=>load(false)}>Retry</Button></div>
   :products.length===0?<div className="py-16 text-center">
     <PackageSearch className="mx-auto text-zinc-300" size={48}/>
     <p className="mt-3 font-black text-lg">No deals this big right now</p>
     <p className="text-sm text-zinc-500 mt-1 max-w-md mx-auto">
      {`No discounted products${q?` for “${q}”`:""}${cat?` in ${cat}`:""}${band>1?` at ${band}%+ off`:""} right now. Deals sync automatically — try relaxing one filter.`}</p>
     <div className="mt-4 flex gap-2 justify-center flex-wrap">
      {q&&<Button variant="outline" onClick={()=>{setQ("");setInput("");}}>Clear search</Button>}
      {band>1&&<Button variant="outline" onClick={()=>setBand(1)}>Show all deals</Button>}
      {cat&&<Button variant="outline" onClick={()=>setCat("")}>All deal categories</Button>}
     </div></div>
   :<div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
     {products.map((p,i)=><ProductCard key={p.id} p={p} i={i}/>)}
    </div>}
   <div ref={sentinelRef} aria-live="polite">
    {loadingMore&&<div className="mt-4"><ProductGridSkeleton count={4}/></div>}
    {!loading&&!loadingMore&&products.length>0&&!hasMoreRef.current&&
     <p className="text-center text-sm font-semibold text-zinc-500 py-6">
      You have seen every deal here. New deals sync automatically.</p>}
   </div>
  </section>
 </div>;
}
