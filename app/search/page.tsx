"use client"; import { Suspense, useEffect, useState } from "react";
import Link from "next/link"; import { useRouter, useSearchParams } from "next/navigation";
import { Search, X, TrendingUp, Clock, SlidersHorizontal } from "lucide-react";
import { PageHead } from "@/components/page-head"; import { Button } from "@/components/ui/button";
import { useProductFeed, FeedGrid } from "@/components/product-feed";

// Search results ka alag page: sort tabs, filters, No products par wajah +
// ek tap sab se sakht filter relax, trending suggestions, infinite auto-load.
function SearchInner(){
 const params=useSearchParams(); const router=useRouter();
 const q=params.get("q")||"";
 const [input,setInput]=useState(q);
 const [sort,setSort]=useState("featured");
 const [max,setMax]=useState(0); const [minP,setMinP]=useState(0);
 const [minRating,setMinRating]=useState(0); const [minDiscount,setMinDiscount]=useState(0);
 const [freeOnly,setFreeOnly]=useState(false);
 const [filterOpen,setFilterOpen]=useState(false);
 const [dSort,setDSort]=useState("featured"); const [dMax,setDMax]=useState(0);
 const [dMinP,setDMinP]=useState(0); const [dRating,setDRating]=useState(0);
 const [dDiscount,setDDiscount]=useState(0); const [dFree,setDFree]=useState(false);
 const openFilters=()=>{ setDSort(sort); setDMax(max); setDMinP(minP);
  setDRating(minRating); setDDiscount(minDiscount); setDFree(freeOnly);
  setFilterOpen(true); };
 const applyFilters=()=>{ setSort(dSort); setMax(dMax); setMinP(dMinP);
  setMinRating(dRating); setMinDiscount(dDiscount); setFreeOnly(dFree);
  setFilterOpen(false); };
 const clearFilters=()=>{ setDSort("featured"); setDMax(0); setDMinP(0);
  setDRating(0); setDDiscount(0); setDFree(false); };
 const [recent,setRecent]=useState<string[]>([]);
 const [top,setTop]=useState<{term:string;count:number|null}[]>([]);
 useEffect(()=>{ setInput(q);
  try{ setRecent(JSON.parse(localStorage.getItem("museshop-recent")||"[]")); }catch{} },[q]);
 // Top searches asal search log se (YouTube jaisay number ke sath).
 useEffect(()=>{ let on=true;
  fetch("/api/top-searches?limit=10").then(r=>r.json())
   .then(d=>{ if(on&&Array.isArray(d.top)) setTop(d.top); }).catch(()=>{});
  return ()=>{ on=false; }; },[]);
 const go=(term:string)=>{ const t=term.trim(); if(!t) return;
  try{ const next=[t,...recent.filter(x=>x.toLowerCase()!==t.toLowerCase())].slice(0,8);
   localStorage.setItem("museshop-recent",JSON.stringify(next)); }catch{}
  router.push(`/search?q=${encodeURIComponent(t)}`); };
 const feed=useProductFeed((offset,limit)=>
  `/api/products?q=${encodeURIComponent(q)}${sort==="featured"&&!max&&!minP&&!minRating&&!minDiscount&&!freeOnly?"&log=1":""}&sort=${sort}&maxPrice=${max}&minPrice=${minP}&minRating=${minRating}&minDiscount=${minDiscount}${freeOnly?"&free=1":""}&limit=${limit}&offset=${offset}`,
  [q,sort,max,minP,minRating,minDiscount,freeOnly]);
 const chips=[
  max&&{label:`Under $${max}`,clear:()=>setMax(0)},
  minP&&{label:`Over $${minP}`,clear:()=>setMinP(0)},
  minRating&&{label:`${minRating}★ & up`,clear:()=>setMinRating(0)},
  minDiscount&&{label:`${minDiscount}%+ off`,clear:()=>setMinDiscount(0)},
  freeOnly&&{label:"Free delivery",clear:()=>setFreeOnly(false)},
 ].filter(Boolean) as {label:string;clear:()=>void}[];
 const relax=freeOnly?{label:"Remove free delivery filter",fn:()=>setFreeOnly(false)}
  :minDiscount?{label:`Remove ${minDiscount}%+ off filter`,fn:()=>setMinDiscount(0)}
  :minRating?{label:`Remove ${minRating}★ & up filter`,fn:()=>setMinRating(0)}
  :(minP||max)?{label:"Remove price filter",fn:()=>{setMinP(0);setMax(0);}}:null;
 const chip=(active:boolean)=>`shrink-0 rounded-full px-4 min-h-10 text-sm font-black border inline-flex items-center justify-center ${
   active?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`;
 return <div className="pb-4">
  <PageHead title={q?`Results for “${q}”`:"Search"}
   sub="Live products, real prices, delivery fee shown at checkout."/>
  <form className="mt-4 flex gap-2" onSubmit={e=>{e.preventDefault();go(input);}}>
   <label className="flex-1 min-w-0 flex items-center gap-2 bg-white rounded-full pl-4 pr-2 h-12 border-2 border-violet-500/70 focus-within:border-violet-600">
    <Search size={18} className="text-violet-600 shrink-0"/>
    <input value={input} onChange={e=>setInput(e.target.value)}
     aria-label="Search products" autoComplete="off"
     placeholder="Search products, brands and deals…"
     className="flex-1 min-w-0 outline-none text-sm bg-transparent"/>
    {input&&<button type="button" aria-label="Clear search"
     onClick={()=>setInput("")} className="h-10 w-10 grid place-items-center text-zinc-400 shrink-0"><X size={16}/></button>}
   </label>
   <button className="grad text-white text-sm font-black rounded-full h-12 px-5 shrink-0">
    Search</button>
  </form>
  {!q&&<div className="mt-5 bg-white rounded-3xl border border-violet-50 p-5">
   {recent.length>0&&<><p className="text-xs font-black text-zinc-500 flex items-center gap-1">
     <Clock size={13}/>Search history</p>
    <div className="mt-2 flex flex-wrap gap-1.5">{recent.map(t=>
     <button key={t} onClick={()=>go(t)}
      className="rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold">{t}</button>)}</div></>}
   <p className="mt-4 text-xs font-black text-zinc-500 flex items-center gap-1">
    <TrendingUp size={13}/>Top searches</p>
   {top.length>0?<ol className="mt-2 divide-y divide-violet-50">
    {top.map((t,i)=>
     <li key={t.term}><button onClick={()=>go(t.term)}
      className="w-full flex items-center gap-3 min-h-12 py-2.5 text-left hover:bg-violet-50/60 rounded-xl px-2">
      <span className={`w-6 shrink-0 text-center text-sm font-black ${i<3?"text-rose-600":"text-zinc-400"}`}>{i+1}</span>
      <TrendingUp size={15} className="text-violet-500 shrink-0"/>
      <span className="flex-1 min-w-0 truncate text-sm font-semibold capitalize">{t.term}</span>
      {t.count!=null&&t.count>1&&<span className="text-[11px] font-bold text-zinc-400 shrink-0">
       {t.count.toLocaleString()} searches</span>}
     </button></li>)}
   </ol>:<div className="mt-2 flex flex-wrap gap-1.5">
    {["hoodie","earbuds","watch","shoes","bag","phone","t-shirt","mug"].map(t=>
     <button key={t} onClick={()=>go(t)}
      className="rounded-full border border-violet-100 px-3 py-1.5 text-xs font-semibold">{t}</button>)}
   </div>}</div>}
  {q&&<>
   <div className="mt-4 flex gap-2 items-center">
    <div className="flex gap-2 overflow-x-auto no-scrollbar flex-1" aria-label="Sort results">
     {[["featured","Best Match"],["trending","Top Sales"],["new","New Arrival"],
       ["price-asc","Price: Low to High"],["price-desc","Price: High to Low"],
       ["rating","Top Rated"],["discount","Biggest Discount"]].map(([v,label])=>
      <button key={v} onClick={()=>setSort(v)} className={chip(sort===v)}>{label}</button>)}
    </div>
    <button onClick={openFilters} aria-haspopup="dialog"
     className="shrink-0 h-10 px-4 rounded-full grad text-white text-sm font-black inline-flex items-center gap-1.5">
     <SlidersHorizontal size={15}/>Filter{chips.length?` (${chips.length})`:""}</button>
   </div>
   {filterOpen&&<div className="fixed inset-0 z-50 bg-black/50" role="dialog" aria-modal="true" aria-label="Filters"
     onClick={()=>setFilterOpen(false)}>
    <div className="sheet-up sm:drawer-in absolute inset-x-0 bottom-0 sm:inset-x-auto sm:right-0 sm:top-0 sm:w-[420px] bg-white rounded-t-3xl sm:rounded-none max-h-[92dvh] sm:max-h-none sm:h-full overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
     onClick={e=>e.stopPropagation()}>
     <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-zinc-200 sm:hidden" aria-hidden="true"/>
     <div className="flex items-center justify-between">
      <h2 className="text-lg font-black">Filters</h2>
      <button aria-label="Close filters" onClick={()=>setFilterOpen(false)}
       className="h-11 w-11 grid place-items-center rounded-full hover:bg-violet-50 text-zinc-500"><X size={20}/></button>
     </div>
     <h3 className="mt-5 text-sm font-black">Price</h3>
     <div className="mt-2 flex items-center justify-between text-sm font-bold">
      <span className="text-zinc-500">Price range</span>
      <span className="text-violet-700">${dMinP} – {dMax?`$${dMax}`:"Any"}</span>
     </div>
     <label className="mt-2 flex items-center gap-2 text-xs font-bold text-zinc-500">Min
      <input type="range" min={0} max={100} step={5} value={dMinP} aria-label="Minimum price"
       onChange={e=>{const v=+e.target.value; setDMinP(v); if(dMax&&v>dMax)setDMax(v);}}
       className="flex-1 accent-violet-600"/></label>
     <label className="mt-1 flex items-center gap-2 text-xs font-bold text-zinc-500">Max
      <input type="range" min={0} max={100} step={5} value={dMax||100} aria-label="Maximum price"
       onChange={e=>{const v=+e.target.value; setDMax(v>=100?0:v); if(v&&v<dMinP)setDMinP(v);}}
       className="flex-1 accent-violet-600"/></label>
     <div className="mt-2 flex gap-2 flex-wrap">
      {[0,5,10,20,50].map(v=><button key={v} onClick={()=>setDMax(v)}
       className={chip(dMax===v)}>{v?`Under $${v}`:"Any price"}</button>)}
     </div>
     <div className="mt-3 grid grid-cols-2 gap-2">
      <button onClick={()=>setDSort("price-asc")} className={chip(dSort==="price-asc")}>
       Price: Low to High</button>
      <button onClick={()=>setDSort("price-desc")} className={chip(dSort==="price-desc")}>
       Price: High to Low</button>
     </div>
     <h3 className="mt-6 text-sm font-black">Rating</h3>
     <div className="mt-2 flex gap-2 flex-wrap">
      {[0,4,4.5].map(v=><button key={v} onClick={()=>setDRating(v)}
       className={chip(dRating===v)}>{v?`${v}★ & up`:"Any rating"}</button>)}
     </div>
     <h3 className="mt-6 text-sm font-black">Delivery</h3>
     <div className="mt-2"><button onClick={()=>setDFree(!dFree)} aria-pressed={dFree}
       className={chip(dFree)}>Free delivery</button></div>
     <h3 className="mt-6 text-sm font-black">Discount</h3>
     <div className="mt-2 flex gap-2 flex-wrap">
      {[0,30,50].map(v=><button key={v} onClick={()=>setDDiscount(v)}
       className={chip(dDiscount===v)}>{v?`${v}%+ off`:"Any discount"}</button>)}
     </div>
     <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-1 mt-8 flex gap-2 bg-white border-t border-violet-50">
      <button onClick={clearFilters}
       className="flex-1 h-12 rounded-full border border-violet-200 text-sm font-black">Clear</button>
      <button onClick={applyFilters}
       className="flex-[2] h-12 rounded-full grad text-white text-sm font-black">Apply filters</button>
     </div>
    </div>
   </div>}
   {chips.length>0&&<div className="mt-3 flex gap-2 flex-wrap">
    {chips.map(c=><button key={c.label} onClick={c.clear}
      className="text-xs bg-violet-100 text-violet-800 rounded-full px-3 py-1 font-semibold inline-flex items-center gap-1">
      {c.label}<X size={12}/></button>)}
    <button className="text-xs underline" onClick={()=>{
      setMax(0);setMinP(0);setMinRating(0);setMinDiscount(0);setFreeOnly(false);}}>Clear all</button>
   </div>}
   {feed.meta?.searchedFor&&q&&feed.meta.searchedFor.toLowerCase()!==q.trim().toLowerCase()&&
    <p className="mt-3 text-sm font-semibold text-zinc-500">Did you mean{" "}
     <button onClick={()=>go(feed.meta.searchedFor)}
      className="font-black text-violet-700 underline">{feed.meta.searchedFor}</button>?
     {" "}Showing those results below.</p>}
   {(feed.meta?.suggestions?.length>0)&&<div className="mt-3 flex gap-1.5 flex-wrap items-center">
    <span className="text-xs font-black text-zinc-500">Related:</span>
    {feed.meta.suggestions.map((t:string)=>
     <button key={t} onClick={()=>go(t)}
      className="rounded-full border border-violet-100 bg-white px-3 py-1.5 text-xs font-semibold">{t}</button>)}
   </div>}
   {(feed.meta?.appliedMaxPrice>0)&&<p className="mt-2 text-xs text-zinc-500">
    Showing products under ${Number(feed.meta.appliedMaxPrice).toFixed(2)} from your search.</p>}
   <div className="mt-4">
    <FeedGrid feed={feed} emptyTitle="No products found"
     emptyText={chips.length
       ?`Your filters together are too strict (${chips.map(c=>c.label).join(" · ")}). Remove the strictest one to see results.`
       :`Nothing matched “${q}” right now. Try a shorter or different search.`}
     emptyAction={<>
       {relax&&<Button onClick={relax.fn}>{relax.label}</Button>}
       <Button variant="outline" onClick={()=>{
         setMax(0);setMinP(0);setMinRating(0);setMinDiscount(0);setFreeOnly(false);}}>
         Clear filters</Button>
       {["earbuds","watch","shoes"].map(t=>
        <Button key={t} variant="outline" onClick={()=>go(t)}>Try “{t}”</Button>)}
     </>}
     endText="You have seen every result. Try another search for more."/>
   </div>
  </>}
 </div>;
}
export default function SearchPage(){ return <Suspense><SearchInner/></Suspense>; }
