"use client"; import { useCallback, useEffect, useRef, useState } from "react";
import { PackageSearch, RefreshCw } from "lucide-react";
import { useStore } from "@/components/store"; import { Button } from "@/components/ui/button";
import { ProductCard, ProductGridSkeleton, uniqProducts } from "@/components/product-card";
import { fetchJsonRetry } from "@/lib/fetch-json";

// Shared infinite auto-load feed — deals/search/category sab yahi use karte
// hain: scroll par agla page khud, skeleton, error retry, empty state.
export function useProductFeed(makeUrl:(offset:number,limit:number)=>string,
 deps:any[],filter?:(p:any)=>boolean){
 const {dataSaver}=useStore()||{};
 const PAGE=dataSaver?12:20;
 const [products,setProducts]=useState<any[]>([]);
 const [loading,setLoading]=useState(true); const [loadingMore,setLoadingMore]=useState(false);
 const [err,setErr]=useState(false); const [hasMore,setHasMore]=useState(false);
 const [settled,setSettled]=useState(false);
 const [meta,setMeta]=useState<any>(null);
 const offsetRef=useRef(0); const hasMoreRef=useRef(false);
 const busyRef=useRef(false); const keyRef=useRef("");
 const seenRef=useRef(new Set<string>()); const emptyStreakRef=useRef(0);
 const sentinelRef=useRef<HTMLDivElement>(null);
 const totalRef=useRef(0); const errMoreRef=useRef(false);
 const prefetchRef=useRef(new Map<string,Promise<any>>());
 const [errMore,setErrMore]=useState(false);
 const load=useCallback(async(append:boolean)=>{
  const key=deps.join("|"); keyRef.current=key;
  if(busyRef.current) return; busyRef.current=true;
  if(append) setLoadingMore(true); else { setLoading(true); setErr(false); setSettled(false);
   offsetRef.current=0; seenRef.current=new Set(); emptyStreakRef.current=0; }
  errMoreRef.current=false; setErrMore(false);
  try{
   // Duplicate/filter se page kam reh jaye to wahin rukna nahi: aglay
   // pages khud lao jab tak page bhar na jaye ya asal total khatam na
   // ho. Rukawat sirf tab jab offset aage hi na barhe (infinite loop
   // se bachao) — "seen everything" sirf asal khatam par.
   let got=0;
   for(let attempt=0;attempt<25;attempt++){
    const beforeOffset=append||attempt>0?offsetRef.current:0;
    // Slow net: lamba timeout + khud auto-retry, error dabana na pade.
    const url=makeUrl(beforeOffset,PAGE);
    const pre=prefetchRef.current.get(url);
    const d=(pre?await pre:null)||await fetchJsonRetry(url,
     {attempts:5,timeoutMs:dataSaver?25_000:20_000});
    if(keyRef.current!==key) return;
    if(!append&&attempt===0) setMeta({searchedFor:d.searchedFor||"",originalQuery:d.originalQuery||"",total:d.total,
     suggestions:d.suggestions||[],appliedMaxPrice:d.appliedMaxPrice||0,appliedMinPrice:d.appliedMinPrice||0});
    if(typeof d.total==="number") totalRef.current=d.total;
    let incoming=uniqProducts(d.products||[]);
    if(filter) incoming=incoming.filter(filter);
    const fresh=incoming.filter((x:any)=>!seenRef.current.has(x.id));
    fresh.forEach((x:any)=>seenRef.current.add(x.id));
    got+=fresh.length;
    setProducts(prev=>(append||attempt>0)?uniqProducts([...prev,...fresh]):fresh);
    const next=d.nextOffset??(beforeOffset+PAGE);
    offsetRef.current=next;
    // API hasMore false keh de lekin total baaki ho to feed band nahi.
    const more=!!d.hasMore||(totalRef.current>0&&next<totalRef.current);
    hasMoreRef.current=more; setHasMore(more);
    // Agle 2 page pehle se tayyar (Data Saver par bhi, payload ~3KB):
    // scroll par skeleton aam tor par dikhe hi na.
    if(more) for(const off of [next,next+PAGE]){
     const u=makeUrl(off,PAGE);
     if(!prefetchRef.current.has(u))
      prefetchRef.current.set(u,fetchJsonRetry(u,
       {attempts:5,timeoutMs:dataSaver?25_000:20_000}).catch(()=>null));
    }
    if(prefetchRef.current.size>12) prefetchRef.current.clear();
    if(!more) break;
    if(got>=PAGE) break;
    if(next<=beforeOffset) break; // offset atka hai, loop nahi
   }
   if(!append) setSettled(true);
  }catch{ if(keyRef.current===key){
    if(!append){ setProducts([]); setErr(true); }
    else { errMoreRef.current=true; setErrMore(true); } } }
  finally{ busyRef.current=false; setLoading(false); setLoadingMore(false); }
 },deps); // eslint-disable-line
 // Error aa bhi jaye to khud dobara try: user ko button na dabana pade.
 useEffect(()=>{ if(!err&&!errMore) return;
  const t=setTimeout(()=>{ errMore?load(true):load(false); },10_000);
  return ()=>clearTimeout(t); },[err,errMore,load]);
 useEffect(()=>{ offsetRef.current=0; hasMoreRef.current=false; setHasMore(false);
  load(false); },[load]);
 // Fresh sync (app khula/tab wapas/online): upar hon to fresh data
 // la kar UI badlo, deep scroll par jagah na hilao.
 useEffect(()=>{ const onSync=()=>{ if(window.scrollY<1200&&!busyRef.current){
   prefetchRef.current.clear(); load(false); } };
  window.addEventListener("ms:fresh-sync",onSync);
  return ()=>window.removeEventListener("ms:fresh-sync",onSync); },[load]);
 useEffect(()=>{ const el=sentinelRef.current; if(!el) return;
  const ob=new IntersectionObserver(es=>{
   if(es.some(e=>e.isIntersecting)&&hasMoreRef.current&&!errMoreRef.current) load(true); },
   {rootMargin:dataSaver?"1600px 0px":"2600px 0px"});
  ob.observe(el); return ()=>ob.disconnect();
 },[load,products.length,dataSaver,loading,loadingMore,hasMore]);
 // Page kam/duplicate nikla aur sentinel ab bhi screen ke qareeb hai to
 // observer dobara fire nahi hota — khud check karke agla page lao.
 useEffect(()=>{ if(loading||loadingMore||!hasMore||errMore) return;
  const el=sentinelRef.current; if(!el) return;
  const near=el.getBoundingClientRect().top<window.innerHeight+(dataSaver?1600:2600);
  if(near) load(true);
 },[loading,loadingMore,hasMore,errMore,products.length,load,dataSaver]);
 return {products,loading,loadingMore,err,errMore,hasMore,meta,sentinelRef,settled,
  retry:()=>load(false),retryMore:()=>load(true),dataSaver};
}

export function FeedGrid({feed,emptyTitle,emptyText,emptyAction,endText}:{
 feed:ReturnType<typeof useProductFeed>; emptyTitle:string; emptyText:string;
 emptyAction?:React.ReactNode; endText?:string}){
 const {products,loading,loadingMore,err,errMore,hasMore,meta,sentinelRef,retry,retryMore,dataSaver,settled}=feed;
 const corrected=meta?.searchedFor&&meta?.originalQuery&&
  meta.searchedFor.toLowerCase()!==String(meta.originalQuery).toLowerCase();
 return <section>
  {corrected&&products.length>0&&<p className="mb-3 text-sm font-semibold text-zinc-500">
   Showing results for <b className="text-zinc-800">“{meta.searchedFor}”</b>
   {" "}instead of “{meta.originalQuery}”.</p>}
  {(loading||!settled)&&products.length===0&&!err?<ProductGridSkeleton count={4}/>
  :err?<div className="py-16 text-center px-2">
    <RefreshCw className="mx-auto text-zinc-300" size={44}/>
    <p className="mt-3 font-black text-lg">Products could not load</p>
    <p className="text-sm text-zinc-500 mt-1">Connection is slow — retrying automatically…</p>
    <Button className="mt-4" onClick={retry}>Retry</Button></div>
  :products.length===0?<div className="py-16 text-center px-2">
    <PackageSearch className="mx-auto text-zinc-300" size={48}/>
    <p className="mt-3 font-black text-lg">{emptyTitle}</p>
    <p className="text-sm text-zinc-500 mt-1 max-w-md mx-auto">{emptyText}</p>
    {emptyAction&&<div className="mt-4 flex gap-2 justify-center flex-wrap">{emptyAction}</div>}
   </div>
  :<div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
    {products.map((p,i)=><ProductCard key={p.id} p={p} i={i}/>)}
   </div>}
  <div ref={sentinelRef} aria-live="polite">
   {loadingMore&&<div className="mt-4"><p className="text-center text-xs font-bold text-zinc-400 py-2 animate-pulse">Loading more products…</p><ProductGridSkeleton count={2}/></div>}
   {errMore&&!loadingMore&&<div className="text-center py-4">
     <p className="text-sm text-zinc-500">Connection is slow — more products will load automatically…</p>
     <Button className="mt-2" variant="outline" onClick={retryMore}>Try again</Button></div>}
   {!loading&&!loadingMore&&settled&&products.length>0&&!hasMore&&
    <p className="text-center text-sm font-semibold text-zinc-500 py-6">
     {endText||"You have seen everything here."}</p>}
  </div>
 </section>;
}
