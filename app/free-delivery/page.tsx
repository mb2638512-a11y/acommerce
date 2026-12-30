"use client"; import { useCallback, useEffect, useRef, useState } from "react";
import { Truck, Search, X, PackageSearch, RefreshCw } from "lucide-react";
import { useStore } from "@/components/store"; import { PageHead } from "@/components/page-head";
import { ProductCard, ProductGridSkeleton, uniqProducts } from "@/components/product-card";
import { Button } from "@/components/ui/button"; import { fetchJsonRetry } from "@/lib/fetch-json";

// Free delivery ka alag page: sirf woh products jin par supplier is
// mulk ke liye asal free shipping deta hai (freight 0 verify). Scan
// real-time hota hai, is liye kam hon to saaf likha aata hai ke abhi
// scan ho raha hai — fake product/tag kabhi nahi.
const SORTS=[["featured","Featured"],["trending","Top sales"],["rating","Top rated"],
 ["price-asc","Price: low"],["price-desc","Price: high"],["deals","Biggest discount"]] as const;

export default function FreeDeliveryPage(){
 const {dataSaver,countryName="Pakistan"}=useStore()||{};
 const PAGE=dataSaver?8:10;
 const [q,setQ]=useState(""); const [input,setInput]=useState("");
 const [cat,setCat]=useState(""); const [cats,setCats]=useState<string[]>([]);
 const [sort,setSort]=useState("featured");
 const [products,setProducts]=useState<any[]>([]);
 const [loading,setLoading]=useState(true); const [loadingMore,setLoadingMore]=useState(false);
 const [err,setErr]=useState(false); const [scanned,setScanned]=useState(0);
 const [scanning,setScanning]=useState(false);
 const [hasMore,setHasMore]=useState(false); const [errMore,setErrMore]=useState(false);
 const offsetRef=useRef(0); const hasMoreRef=useRef(false);
 const busyRef=useRef(false); const keyRef=useRef("");
 const seenRef=useRef(new Set<string>()); const errMoreRef=useRef(false);
 const sentinelRef=useRef<HTMLDivElement>(null); const [retryTick,setRetryTick]=useState(0); const retryNRef=useRef(0);

 useEffect(()=>{ fetch("/api/categories?parent=0&limit=38").then(r=>r.json())
   .then(d=>setCats((d.categories||[]).map((c:any)=>c.name).filter(Boolean).slice(0,24)))
   .catch(()=>{}); },[]);

 const load=useCallback(async(reset:boolean)=>{
  const key=`${q}|${cat}|${sort}`;
  if(busyRef.current) return;
  if(reset){ keyRef.current=key; offsetRef.current=0; hasMoreRef.current=true;
    seenRef.current=new Set(); setProducts([]); setScanned(0); setLoading(true); }
  if(!hasMoreRef.current&&!reset) return;
  busyRef.current=true; setErr(false);
  errMoreRef.current=false; setErrMore(false);
  if(!reset) setLoadingMore(true);
  try{
   // Scan mein free kam/duplicate milein lekin candidates baaki hon to
   // aglay pages khud scan karo, page bharnay ya asal khatam tak.
   let got=0;
   for(let attempt=0;attempt<25;attempt++){
    const beforeOffset=offsetRef.current;
    const d=await fetchJsonRetry(`/api/free-delivery?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}&sort=${sort}&limit=${PAGE}&offset=${beforeOffset}`,
     {attempts:3,timeoutMs:dataSaver?25_000:20_000});
    if(keyRef.current!==key) return;
    const next=d.nextOffset??beforeOffset;
    offsetRef.current=next;
    hasMoreRef.current=!!d.hasMore; setHasMore(!!d.hasMore);
    setScanned(s=>(reset&&attempt===0?0:s)+(d.scanned||0));
    setScanning(!!d.scanning);
    const fresh=uniqProducts(d.products||[])
      .filter((x:any)=>!seenRef.current.has(x.id));
    fresh.forEach((x:any)=>seenRef.current.add(x.id));
    got+=fresh.length;
    setProducts(prev=>uniqProducts([...(reset&&attempt===0?[]:prev),...fresh]));
    if(!d.hasMore||got>=PAGE||next<=beforeOffset) break;
   }
  }catch{ if(keyRef.current===key){
    if(reset) setErr(true);
    else { errMoreRef.current=true; setErrMore(true); }
    setRetryTick(x=>x+1); } }
  finally{ busyRef.current=false; setLoading(false); setLoadingMore(false); }
 },[q,cat,sort,PAGE]);

 useEffect(()=>{ load(true); },[load]);
 // Error par khud retry hamesha, user ko button na dabana pade.
 useEffect(()=>{ if(!err&&!errMore){ retryNRef.current=0; return; }
  const delay=Math.min(30_000,5_000*2**retryNRef.current); retryNRef.current++;
  const t=setTimeout(()=>load(errMore?false:true),delay);
  return ()=>clearTimeout(t); },[err,errMore,load,retryTick]);
 useEffect(()=>{
  const el=sentinelRef.current; if(!el) return;
  const ob=new IntersectionObserver(es=>{
   if(es[0].isIntersecting&&hasMoreRef.current&&!busyRef.current&&!errMoreRef.current) load(false);
  },{rootMargin:"1400px 0px"});
  ob.observe(el); return ()=>ob.disconnect();
 },[load,products.length,loading,loadingMore,hasMore]);
 useEffect(()=>{ if(loading||loadingMore||!hasMore||errMore) return;
  const el=sentinelRef.current; if(!el) return;
  if(el.getBoundingClientRect().top<window.innerHeight+1400) load(false);
 },[loading,loadingMore,hasMore,errMore,products.length,load]);

 return <div className="mx-auto max-w-7xl px-3 sm:px-6 py-4">
  <PageHead title="Free Delivery"
   sub={`Only products with verified free shipping to ${countryName}`}/>
  <form className="mt-3 flex items-center gap-2 bg-white border rounded-full px-4 py-2.5"
   onSubmit={e=>{e.preventDefault(); setQ(input.trim());}}>
   <Search size={16} className="text-zinc-400 shrink-0"/>
   <input value={input} onChange={e=>setInput(e.target.value)}
    placeholder="Search free delivery products…"
    className="w-full outline-none text-sm bg-transparent min-w-0"/>
   {input&&<button type="button" aria-label="Clear" onClick={()=>{setInput("");setQ("");}}>
    <X size={15} className="text-zinc-400"/></button>}
  </form>
  <div className="mt-3 flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
   <button onClick={()=>setCat("")}
    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold border ${!cat?"bg-violet-600 text-white border-violet-600":"bg-white text-zinc-600"}`}>All</button>
   {cats.map(c=><button key={c} onClick={()=>setCat(cat===c?"":c)}
    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold border ${cat===c?"bg-violet-600 text-white border-violet-600":"bg-white text-zinc-600"}`}>{c}</button>)}
  </div>
  <div className="mt-2 flex items-center gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
   {SORTS.map(([v,label])=><button key={v} onClick={()=>setSort(v)}
    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold border ${sort===v?"bg-zinc-900 text-white border-zinc-900":"bg-white text-zinc-600"}`}>{label}</button>)}
  </div>
  <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
   <Truck size={14}/>Free shipping verified for {countryName}
   {scanned>0&&<span className="text-zinc-400 font-normal">· {scanned} products checked{scanning?" · still scanning…":""}</span>}
  </p>
  {err&&<p className="mt-3 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1.5">
    <RefreshCw size={12} className="animate-spin"/>Slow connection — checking free delivery automatically…</p>}
  {(loading||err)&&!products.length?<div className="mt-4"><ProductGridSkeleton count={4}/></div>
  :!products.length?<div className="mt-10 text-center">
    <Truck className="mx-auto text-zinc-300" size={44}/>
    <p className="mt-2 font-bold">No verified free delivery products found yet</p>
    <p className="text-sm text-zinc-500 mt-1">{scanning||hasMoreRef.current
      ?"We are still scanning — more products are being checked for free shipping."
      :`We checked ${scanned} products and none had free shipping to ${countryName}. Try another search or category.`}</p>
    {(scanning||hasMoreRef.current)&&<Button className="mt-3" onClick={()=>load(false)}>
     <RefreshCw size={14}/>Keep scanning</Button>}</div>
  :<><div className="mt-4 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
     {products.map((p,i)=><ProductCard key={p.id} p={p} i={i}/>)}
    </div>
    {loadingMore&&<div className="mt-4"><ProductGridSkeleton count={4}/></div>}
    <div ref={sentinelRef} className="h-8"/></>}
 </div>;
}
