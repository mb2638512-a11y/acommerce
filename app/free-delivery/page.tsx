"use client"; import { useCallback, useEffect, useRef, useState } from "react";
import { Truck, Search, X, PackageSearch, RefreshCw } from "lucide-react";
import { useStore } from "@/components/store"; import { PageHead } from "@/components/page-head";
import { ProductCard, ProductGridSkeleton, uniqProducts } from "@/components/product-card";
import { Button } from "@/components/ui/button";

// Free delivery ka alag page: sirf woh products jin par supplier is
// mulk ke liye asal free shipping deta hai (freight 0 verify). Scan
// real-time hota hai, is liye kam hon to saaf likha aata hai ke abhi
// scan ho raha hai — fake product/tag kabhi nahi.
const SORTS=[["featured","Featured"],["trending","Top sales"],["rating","Top rated"],
 ["price-asc","Price: low"],["price-desc","Price: high"],["deals","Biggest discount"]] as const;

export default function FreeDeliveryPage(){
 const {dataSaver,countryName="Pakistan"}=useStore()||{};
 const PAGE=dataSaver?12:20;
 const [q,setQ]=useState(""); const [input,setInput]=useState("");
 const [cat,setCat]=useState(""); const [cats,setCats]=useState<string[]>([]);
 const [sort,setSort]=useState("featured");
 const [products,setProducts]=useState<any[]>([]);
 const [loading,setLoading]=useState(true); const [loadingMore,setLoadingMore]=useState(false);
 const [err,setErr]=useState(false); const [scanned,setScanned]=useState(0);
 const [scanning,setScanning]=useState(false);
 const offsetRef=useRef(0); const hasMoreRef=useRef(false);
 const busyRef=useRef(false); const keyRef=useRef("");
 const sentinelRef=useRef<HTMLDivElement>(null);

 useEffect(()=>{ fetch("/api/categories?parent=0&limit=38").then(r=>r.json())
   .then(d=>setCats((d.categories||[]).map((c:any)=>c.name).filter(Boolean).slice(0,24)))
   .catch(()=>{}); },[]);

 const load=useCallback(async(reset:boolean)=>{
  const key=`${q}|${cat}|${sort}`;
  if(busyRef.current&&!reset) return;
  if(reset){ keyRef.current=key; offsetRef.current=0; hasMoreRef.current=true;
    setProducts([]); setScanned(0); setLoading(true); }
  if(!hasMoreRef.current&&!reset) return;
  busyRef.current=true; setErr(false);
  if(!reset) setLoadingMore(true);
  try{
   const r=await fetch(`/api/free-delivery?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}&sort=${sort}&limit=${PAGE}&offset=${offsetRef.current}`);
   const d=await r.json();
   if(keyRef.current!==key) return;
   if(!r.ok) throw new Error(d.error||"failed");
   offsetRef.current=d.nextOffset??offsetRef.current;
   hasMoreRef.current=!!d.hasMore;
   setScanned(s=>(reset?0:s)+(d.scanned||0));
   setScanning(!!d.scanning);
   setProducts(prev=>uniqProducts([...(reset?[]:prev),...(d.products||[])]));
   // Scan mein free kam mile lekin aur candidates hain to khud aage
   // scan karo taake page bharta rahe, user ko khaali na dikhe.
   if(d.hasMore&&(d.products||[]).length<PAGE/2){
     busyRef.current=false;
     setTimeout(()=>load(false),50);
     return;
   }
  }catch{ if(keyRef.current===key) setErr(true); }
  finally{ busyRef.current=false; setLoading(false); setLoadingMore(false); }
 },[q,cat,sort,PAGE]);

 useEffect(()=>{ load(true); },[load]);
 useEffect(()=>{
  const el=sentinelRef.current; if(!el) return;
  const ob=new IntersectionObserver(es=>{
   if(es[0].isIntersecting&&hasMoreRef.current&&!busyRef.current) load(false);
  },{rootMargin:"600px"});
  ob.observe(el); return ()=>ob.disconnect();
 },[load,products.length]);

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
  {loading?<div className="mt-4"><ProductGridSkeleton count={8}/></div>
  :err&&!products.length?<div className="mt-10 text-center">
    <PackageSearch className="mx-auto text-zinc-300" size={44}/>
    <p className="mt-2 font-bold">Could not check free delivery right now</p>
    <Button className="mt-3" onClick={()=>load(true)}><RefreshCw size={14}/>Try again</Button></div>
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
