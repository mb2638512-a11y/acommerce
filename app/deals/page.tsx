"use client"; import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Zap, TicketPercent, Check, PackageSearch, RefreshCw, Search, X, LayoutGrid } from "lucide-react";
import { useStore } from "@/components/store"; import { PageHead } from "@/components/page-head";
import { ProductCard, ProductGridSkeleton, uniqProducts } from "@/components/product-card";
import { Button } from "@/components/ui/button";
import { fetchJsonRetry } from "@/lib/fetch-json";

// Discount/Flash Sale ka alag page: sirf asal discount (supplier ki purani
// qeemat sale se zyada ho tabhi), bands, category, sort, infinite auto-load.
// Percent chips poori range mein — lekin chip sirf tab dikhta hai jab
// us range ka asal discounted product API data mein maujood ho.
const BANDS=[{min:5,max:9},{min:10,max:19},{min:20,max:29},{min:30,max:39},
 {min:40,max:49},{min:50,max:59},{min:60,max:69},{min:70,max:79},{min:80,max:95}];
type Band={min:number;max:number};
const bandLabel=(b:Band)=>b.min>=80?"80%+ off":`${b.min}–${b.max}% off`;
const discOf=(p:any)=>p?.compareAtCents>p?.priceCents&&p.compareAtCents>0
 ?Math.round((1-p.priceCents/p.compareAtCents)*100):0;
const bandsFrom=(list:any[])=>BANDS.filter(b=>list.some(p=>{
 const d=discOf(p); return d>=b.min&&d<=b.max; }));
const SORTS=[["discount","Biggest discount"],["price-asc","Price: low"],["price-desc","Price: high"],
 ["rating","Top rated"],["trending","Top sales"]] as const;

function DealsInner(){
 const {dataSaver}=useStore()||{};
 const PAGE=dataSaver?8:10;
 const params=useSearchParams();
 const [band,setBand]=useState<Band|null>(()=>{
  const mn=Number(params.get("minDiscount")||0), mx=Number(params.get("maxDiscount")||0);
  return BANDS.find(b=>b.min===mn&&b.max===mx)||null; });
 const [avail,setAvail]=useState<Band[]>([]);
 const [sort,setSort]=useState("discount");
 const [cat,setCat]=useState(""); const [cats,setCats]=useState<string[]>([]);
 const [q,setQ]=useState(""); const [input,setInput]=useState("");
 const [coupons,setCoupons]=useState<any[]>([]); const [collected,setCollected]=useState("");
 const [products,setProducts]=useState<any[]>([]); const [loading,setLoading]=useState(true);
 const [searchedFor,setSearchedFor]=useState("");
 const [loadingMore,setLoadingMore]=useState(false); const [err,setErr]=useState(false);
 const [hasMore,setHasMore]=useState(false); const [errMore,setErrMore]=useState(false);
 const [countdown,setCountdown]=useState("");
 const offsetRef=useRef(0); const hasMoreRef=useRef(false);
 const phaseRef=useRef(0); // 0=chuna band/cat/search, 1=saari deals (finite ho to aage jud jaye)
 const busyRef=useRef(false); const keyRef=useRef("");
 const seenRef=useRef(new Set<string>()); const emptyStreakRef=useRef(0);
 const sentinelRef=useRef<HTMLDivElement>(null); const [retryTick,setRetryTick]=useState(0); const retryNRef=useRef(0);

 useEffect(()=>{ const upd=()=>{ const now=new Date(); const end=new Date(now);
   end.setHours(23,59,59,999); const ms=Math.max(0,end.getTime()-now.getTime());
   const h=Math.floor(ms/3.6e6),m=Math.floor(ms%3.6e6/6e4),s=Math.floor(ms%6e4/1e3);
   setCountdown(`${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`); };
  upd(); const id=setInterval(upd,1000); return ()=>clearInterval(id); },[]);
 useEffect(()=>{ fetch("/api/home").then(r=>r.json()).then(d=>{
   setCoupons(d.coupons||[]);
   // Shuruaat flash deals ki asal categories se, phir har loaded page se barhti hain.
   setAvail(prev=>bandsFrom([...(d.flash||[]),
     ...prev.flatMap(b=>[{priceCents:100-b.min,compareAtCents:100}])]));
   setCats([...new Set<string>((d.flash||[])
     .filter((x:any)=>x.compareAtCents>x.priceCents&&x.category&&x.category!=="Museshop")
     .map((x:any)=>x.category))]);
  }).catch(()=>{});
  try{ setCollected(localStorage.getItem("ms-coupon")||""); }catch{} },[]);

 const url=(offset:number)=>phaseRef.current===1
  ?`/api/products?q=&category=&sort=discount&minDiscount=1&maxDiscount=0&limit=${PAGE}&offset=${offset}`
  :`/api/products?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}&sort=${sort}&minDiscount=${band?band.min:1}&maxDiscount=${band?band.max:0}&limit=${PAGE}&offset=${offset}`;
 const totalRef=useRef(0); const errMoreRef=useRef(false);
 const load=useCallback(async(append:boolean)=>{
  const key=`${band?`${band.min}-${band.max}`:"all"}|${sort}|${cat}|${q}`; keyRef.current=key;
  if(busyRef.current) return; busyRef.current=true;
  if(append) setLoadingMore(true); else { setLoading(true); setErr(false);
   offsetRef.current=0; seenRef.current=new Set(); emptyStreakRef.current=0; phaseRef.current=0; }
  errMoreRef.current=false; setErrMore(false);
  try{
   // Duplicate/filter se page kam reh jaye to aglay pages khud lao,
   // jab tak page bhar na jaye ya asal total khatam na ho.
   let got=0;
   for(let attempt=0;attempt<25;attempt++){
    const beforeOffset=append||attempt>0?offsetRef.current:0;
    const d=await fetchJsonRetry(url(beforeOffset),
     {attempts:5,timeoutMs:dataSaver?25_000:20_000});
    if(keyRef.current!==key) return;
    if(!append&&attempt===0) setSearchedFor(d.searchedFor||"");
    if(typeof d.total==="number") totalRef.current=d.total;
    if(d.seed&&!append){ // seed snapshot dikhao, asal deals ke liye retry
     const sp=uniqProducts(d.products||[]).slice(0,PAGE);
     if(sp.length){ seenRef.current=new Set(sp.map((x:any)=>x.id)); setProducts(sp); }
     setErr(true); setRetryTick(x=>x+1); return; }
    const incoming=uniqProducts((d.products||[])
      .filter((p:any)=>p.compareAtCents>p.priceCents));
    const fresh=incoming.filter((x:any)=>!seenRef.current.has(x.id));
    fresh.forEach((x:any)=>seenRef.current.add(x.id));
    got+=fresh.length;
    setProducts(prev=>(append||attempt>0)
      ?uniqProducts([...prev,...fresh]):fresh);
    setAvail(prev=>{
     const seen=new Map<string,Band>();
     [...prev,...(d.discountBands||[]),...bandsFrom(incoming)]
      .forEach((b:any)=>{ const m=BANDS.find(x=>x.min===b.min&&x.max===b.max);
        if(m) seen.set(`${m.min}-${m.max}`,m); });
     if(band) seen.set(`${band.min}-${band.max}`,band);
     return BANDS.filter(b=>seen.has(`${b.min}-${b.max}`)); });
    setCats(prev=>[...new Set([...prev,...incoming
      .map((x:any)=>x.category)
      .filter((c:string)=>c&&c!=="Museshop")])].sort());
    const next=d.nextOffset??(beforeOffset+PAGE);
    offsetRef.current=next;
    let more=!!d.hasMore||(totalRef.current>0&&next<totalRef.current);
    // Chuna band/category/search finite khatam: saari deals aage jod do,
    // scroll na ruke jab tak asal deals baaki hain.
    if(!more&&phaseRef.current===0&&(band||cat||q)){
     phaseRef.current=1; offsetRef.current=0; totalRef.current=0; more=true;
     hasMoreRef.current=true; setHasMore(true);
     if(got>=PAGE) break;
     continue;
    }
    hasMoreRef.current=more; setHasMore(more);
    if(!more||got>=PAGE||next<=beforeOffset) break;
   }
  }catch{ if(keyRef.current===key){
    if(!append) setErr(true); // products hon to wahi rehte hain
    else { errMoreRef.current=true; setErrMore(true); }
    setRetryTick(x=>x+1); } }
  finally{ busyRef.current=false; setLoading(false); setLoadingMore(false); }
 },[band,sort,cat,q,PAGE]); // eslint-disable-line
 useEffect(()=>{ offsetRef.current=0; hasMoreRef.current=false; load(false); },[load]);
 // Saari discount types dhoondho: featured sort par har range ke products
 // milte hain, discount sort par sirf baray. Probe q/category ke hisaab se.
 useEffect(()=>{ let dead=false;
  setAvail(band?[band]:[]); // naye search/category par purani ranges saaf
  fetch(`/api/products?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}&sort=featured&minDiscount=1&limit=50&offset=0`)
   .then(r=>r.json()).then(d=>{ if(dead) return;
    setAvail(prev=>{ const seen=new Map<string,Band>();
     [...prev,...(d.discountBands||[]),...bandsFrom(d.products||[])]
      .forEach((b:any)=>{ const m=BANDS.find(x=>x.min===b.min&&x.max===b.max);
        if(m) seen.set(`${m.min}-${m.max}`,m); });
     return BANDS.filter(b=>seen.has(`${b.min}-${b.max}`)); }); })
   .catch(()=>{});
  return ()=>{dead=true;}; },[q,cat]);
 useEffect(()=>{ if(!err&&!errMore){ retryNRef.current=0; return; }
  const delay=Math.min(30_000,5_000*2**retryNRef.current); retryNRef.current++;
  const t=setTimeout(()=>load(errMore),delay);
  return ()=>clearTimeout(t); },[err,errMore,load,retryTick]);
 useEffect(()=>{ const el=sentinelRef.current; if(!el) return;
  const ob=new IntersectionObserver(es=>{
   if(es.some(e=>e.isIntersecting)&&hasMoreRef.current&&!errMoreRef.current) load(true); },
   {rootMargin:dataSaver?"500px 0px":"1400px 0px"});
  ob.observe(el); return ()=>ob.disconnect();
 },[load,products.length,dataSaver,loading,loadingMore,hasMore]);
 useEffect(()=>{ if(loading||loadingMore||!hasMore||errMore) return;
  const el=sentinelRef.current; if(!el) return;
  if(el.getBoundingClientRect().top<window.innerHeight+(dataSaver?500:1400)) load(true);
 },[loading,loadingMore,hasMore,errMore,products.length,load,dataSaver]);

 const collect=(code:string)=>{ setCollected(code);
  try{ localStorage.setItem("ms-coupon",code);
   navigator.clipboard?.writeText(code); }catch{} };
 const chip=(active:boolean)=>`shrink-0 rounded-full px-4 h-9 text-sm font-black border ${
   active?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`;

 return <div className="pb-4">
  <PageHead title="Flash Sale & Deals"
   sub="Real discounts only — prices checked live, delivery fee shown at checkout."/>
  <section className="mt-4 rounded-3xl bg-rose-600 text-white p-4 sm:p-5 flex items-center gap-3 flex-wrap">
   <span className="bg-white/20 rounded-2xl p-2.5"><Zap size={22} fill="currentColor"/></span>
   <div className="flex-1 min-w-[160px]">
    <p className="font-black text-lg leading-tight">Deals ending soon</p>
    <p className="text-sm text-white/85">New deals sync automatically through the day.</p>
   </div>
   <div className="text-center">
    <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">Ends tonight in</p>
    <div className="mt-1 flex items-center gap-1" role="timer"
     aria-label={`Deals end in ${countdown||"…"}`}>
     {(countdown||"--:--:--").split(":").map((part,i)=>
      <span key={i} className="flex items-center gap-1">
       {i>0&&<span className="font-black text-white/70">:</span>}
       <span className="bg-zinc-900 rounded-lg px-2 py-1 font-black tabular-nums min-w-9">
        {part}
        <span className="block text-[8px] font-bold uppercase tracking-wider text-white/60">
         {["hrs","min","sec"][i]}</span></span></span>)}
    </div>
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
  {(q||cat||band)&&<p className="mt-3 text-xs font-semibold text-zinc-500 flex items-center gap-2 flex-wrap">
   Showing deals{q?<> for <b className="text-zinc-800">“{q}”</b></>:""}
   {cat?<> in <b className="text-zinc-800">{cat}</b></>:""}
   {band?<> at <b className="text-zinc-800">{bandLabel(band)}</b></>:""}
   <button className="underline font-black text-violet-700"
    onClick={()=>{setQ("");setInput("");setCat("");setBand(null);}}>Clear all</button></p>}
  <h2 className="mt-5 font-black text-sm flex items-center gap-1.5">
   <LayoutGrid size={16} className="text-violet-600"/>Deal categories
   <span className="text-[11px] font-semibold text-zinc-400">
    only categories with real discounted products</span></h2>
  <div className="mt-2.5 flex gap-2 overflow-x-auto no-scrollbar" aria-label="Discount percent">
   <button onClick={()=>setBand(null)} aria-pressed={!band}
     className={chip(!band)}>All deals</button>
   {avail.map(b=>{ const active=band?.min===b.min&&band?.max===b.max;
    return <button key={`${b.min}-${b.max}`} aria-pressed={active}
     onClick={()=>setBand(active?null:b)}
     className={`shrink-0 rounded-full px-4 h-9 text-sm font-black border ${
      active?"bg-rose-600 text-white border-rose-600":"bg-rose-50 text-rose-700 border-rose-200"}`}>
     {bandLabel(b)}</button>; })}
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

  {q&&searchedFor&&searchedFor.toLowerCase()!==q.toLowerCase()&&products.length>0&&
   <p className="mt-3 text-sm font-semibold text-zinc-500">
    Showing deals for <b className="text-zinc-800">“{searchedFor}”</b> instead of “{q}”.</p>}
  <section className="mt-4">
   {err&&<p className="mb-3 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1.5">
     <RefreshCw size={12} className="animate-spin"/>Slow connection — fresh deals loading automatically…</p>}
   {(loading||err)&&products.length===0?<ProductGridSkeleton count={4}/>
   :products.length===0?<div className="py-16 text-center">
     <PackageSearch className="mx-auto text-zinc-300" size={48}/>
     <p className="mt-3 font-black text-lg">No deals this big right now</p>
     <p className="text-sm text-zinc-500 mt-1 max-w-md mx-auto">
      {`No discounted products${q?` for “${q}”`:""}${cat?` in ${cat}`:""}${band?` at ${bandLabel(band)}`:""} right now. Deals sync automatically — try relaxing one filter.`}</p>
     <div className="mt-4 flex gap-2 justify-center flex-wrap">
      {q&&<Button variant="outline" onClick={()=>{setQ("");setInput("");}}>Clear search</Button>}
      {band&&<Button variant="outline" onClick={()=>setBand(null)}>Show all deals</Button>}
      {cat&&<Button variant="outline" onClick={()=>setCat("")}>All deal categories</Button>}
     </div></div>
   :<div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
     {products.map((p,i)=><ProductCard key={p.id} p={p} i={i}/>)}
    </div>}
   <div ref={sentinelRef} aria-live="polite">
    {loadingMore&&<div className="mt-4"><ProductGridSkeleton count={4}/></div>}
    {errMore&&!loadingMore&&<p className="text-center text-xs font-bold text-amber-700 py-3">Slow connection — more deals will load automatically…</p>}
    {!loading&&!loadingMore&&products.length>0&&!hasMore&&
     <p className="text-center text-sm font-semibold text-zinc-500 py-6">
      You have seen every deal here. New deals sync automatically.</p>}
   </div>
  </section>
 </div>;
}

export default function Deals(){ return <Suspense><DealsInner/></Suspense>; }
