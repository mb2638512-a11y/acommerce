"use client"; import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"; import Link from "next/link"; import { useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, Star, ShoppingCart, Heart, X, BadgePercent, Flame, TrendingUp, Clock, PackageSearch,
 ShieldCheck, Truck, RotateCcw, TicketPercent, LayoutGrid, Zap, Gift, ChevronRight, Check, Sparkles, Shirt, Home as HomeIcon,
 Smartphone, HeartPulse, Dumbbell, Baby, Car, Gem, ShoppingBag, Camera, Mic, Scale, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button"; import { ProductCard as Card } from "@/components/product-card"; import { useStore } from "@/components/store"; import { thumb } from "@/lib/utils"; import { readInterests, sortByScore, type Interests } from "@/lib/personal";
import { fetchJsonRetry } from "@/lib/fetch-json";

// Pehla page halka (20, Data Saver par 12): slow net par products jaldi dikhen,
// baaki infinite scroll prefetch se aata hai. Page size ek jaisa = duplicate nahi.
const uniq=(list:any[])=>{ const seen=new Set(); return (list||[]).filter((x:any)=>x&&x.id&&!seen.has(x.id)&&seen.add(x.id)); };
const disc=(p:any)=>p.compareAtCents>p.priceCents?Math.round((1-p.priceCents/p.compareAtCents)*100):0;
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

function HomeInner(){
 const urlParams=useSearchParams();
 const {dataSaver,cart=[],wishItems=[],fmt=(c:number)=>"$"+(c/100).toFixed(2),countryName="Pakistan",currency="PKR",fxStale=false}=useStore()||{};
 const PAGE_SIZE=dataSaver?8:10; // pehla payload chhota, baaki prefetch
 const [products,setProducts]=useState<any[]>([]); const [loading,setLoading]=useState(true);
 const [loadingMore,setLoadingMore]=useState(false); const [nextOffset,setNextOffset]=useState(10);
 const [hasMore,setHasMore]=useState(false); const [exhausted,setExhausted]=useState(false); const [cats,setCats]=useState<string[]>([]);
 const [q,setQ]=useState(urlParams.get("q")||""); const [suggest,setSuggest]=useState<any[]>([]); const [sugCats,setSugCats]=useState<any[]>([]); const [sugTerms,setSugTerms]=useState<string[]>([]); const [showSug,setShowSug]=useState(false);
 const [searchedFor,setSearchedFor]=useState("");
 const [feed,setFeed]=useState("foryou"); const [recent,setRecent]=useState<string[]>([]);
 const [topSearches,setTopSearches]=useState<{term:string;count:number|null}[]>([]);
 const [refreshTick,setRefreshTick]=useState(0); const [cat,setCat]=useState(urlParams.get("category")||""); const [catId,setCatId]=useState(urlParams.get("categoryId")||"");
 const [catQ,setCatQ]=useState(""); const [catList,setCatList]=useState<any[]>([]);
 const [sort,setSort]=useState("featured"); const [max,setMax]=useState(0); const [minP,setMinP]=useState(0);
 const [minRating,setMinRating]=useState(0); const [open,setOpen]=useState(false);
 const [email,setEmail]=useState(""); const [msg,setMsg]=useState("");
 const [home,setHome]=useState<any>(null); const [banner,setBanner]=useState(0);
 const [collected,setCollected]=useState(""); const [viewed,setViewed]=useState<any[]>([]);
 const [countdown,setCountdown]=useState("");
 const [imgResults,setImgResults]=useState<any[]|null>(null);
 const [imgBusy,setImgBusy]=useState(false); const [imgErr,setImgErr]=useState("");
 // Photo ke baad "More like this": keyword text search infinite scroll.
 const [imgSimilar,setImgSimilar]=useState<any[]>([]);
 const [imgKeyword,setImgKeyword]=useState(""); const [imgLoadingMore,setImgLoadingMore]=useState(false);
 const imgNextRef=useRef(0); const imgHasMoreRef=useRef(false);
 const imgSeenRef=useRef(new Set<string>()); const imgLoadingRef=useRef(false);
 const imgSentinelRef=useRef<HTMLDivElement>(null);
 const [loadErr,setLoadErr]=useState(false); const [settledKey,setSettledKey]=useState("");
 const [minDiscount,setMinDiscount]=useState(0); const [brand,setBrand]=useState("");
 const [voiceOn,setVoiceOn]=useState(false);
 const [personal,setPersonal]=useState<Interests|null>(null); const [personalReady,setPersonalReady]=useState(false);
 const [because,setBecause]=useState<any[]>([]); const [newInCats,setNewInCats]=useState<any[]>([]);
 const [priceDrops,setPriceDrops]=useState<any[]>([]);
 const fileRef=useRef<HTMLInputElement>(null);
 const sentinelRef=useRef<HTMLDivElement>(null);
 const loadingMoreRef=useRef(false); const hasMoreRef=useRef(false);
 const nextOffsetRef=useRef(10); const queryKeyRef=useRef("");
 const seenRef=useRef(new Set<string>()); const totalRef=useRef(0);
 // Finite tab/personal feed khatam ho to general feed jud jata hai —
 // scroll tab tak nahi rukta jab tak asal catalog baaki hai.
 const phaseRef=useRef<"main"|"general">("main"); const mainDoneRef=useRef(false);
 const generalOffsetRef=useRef(0);
 const prefetchRef=useRef(new Map<string,Promise<any>>());
 const inflightRef=useRef(new Map<string,Promise<any>>());
 const pageCacheRef=useRef(new Map<string,{at:number;data:any}>());
 const suggestAbortRef=useRef<AbortController|null>(null);
 const [loadMoreErr,setLoadMoreErr]=useState(false);
 const searching=!!(q.trim()||cat||catId);
 // Footer feed ke beech mein kabhi nahi: jab tak products load ho rahe
 // hain ya aage aur hain, layout footer chhupa rehta hai.
 useEffect(()=>{ const f=document.querySelector("footer") as HTMLElement|null;
  if(f) f.style.display=(loading||loadingMore||imgLoadingMore||(imgResults?imgHasMoreRef.current:!exhausted))?"none":"";
  return ()=>{ if(f) f.style.display=""; }; },[loading,loadingMore,exhausted,imgResults,imgLoadingMore,imgSimilar.length]);
 const personalized=!searching&&feed==="foryou"&&!!personal?.keyword;
 const effMax=!searching&&feed==="under5"?5:!searching&&feed==="under10"?10:max;
 const effMinDiscount=!searching&&feed==="mega"?Math.max(minDiscount,1):minDiscount;
 const effSort=searching?sort:feed==="mega"?"discount":feed==="fast"?"trending":feed==="top"?"rating":feed==="new"?"new":"featured";
 const brands=useMemo(()=>[...new Set(products.map((p:any)=>p.brand).filter(Boolean))].slice(0,12),[products]);
 const shownProducts=useMemo(()=>brand?products.filter((p:any)=>p.brand===brand):products,[products,brand]);
 const paramsKey=[q,cat,catId,effSort,effMax,minP,minRating,effMinDiscount,feed,searching?1:0,personalized?personal!.keyword:""].join("|");
 const buildUrl=useCallback((offset:number,general=false)=>{
  if(general) return `/api/products?q=&category=&categoryId=&sort=featured&maxPrice=0&minPrice=0&minRating=0&minDiscount=0&limit=${PAGE_SIZE}&offset=${offset}`;
  const mr=!searching&&feed==="fast"?Math.max(minRating,4.5):minRating;
  const feedQ=personalized?personal!.keyword:q;
  return `/api/products?q=${encodeURIComponent(feedQ)}&category=${encodeURIComponent(cat)}&categoryId=${catId}&sort=${effSort}&maxPrice=${effMax}&minPrice=${minP}&minRating=${mr}&minDiscount=${effMinDiscount}&limit=${PAGE_SIZE}&offset=${offset}`;
 },[q,cat,catId,effSort,effMax,minP,minRating,effMinDiscount,feed,searching,PAGE_SIZE,personalized,personal]);
 // General feed sirf home tabs par (search/category ka asal end real hai).
 const canGeneral=!searching&&!imgResults;
 // Ek hi URL ki duplicate call kabhi nahi; 30s memory cache se foran jawab.
 const fetchPage=useCallback((url:string)=>{
  const hit=pageCacheRef.current.get(url);
  if(hit&&Date.now()-hit.at<30_000) return Promise.resolve(hit.data);
  const flying=inflightRef.current.get(url);
  if(flying) return flying;
  // 10s timeout: slow net par skeleton hamesha nahi phansta — fail par
  // session-cached products rehte hain, warna saaf Retry dikhta hai.
  // Slow net: lamba timeout + khud auto-retry backoff ke sath.
  const job=fetchJsonRetry(url,{attempts:5,timeoutMs:20_000})
   .then(d=>{ if(d?.products?.length&&!d.seed) pageCacheRef.current.set(url,{at:Date.now(),data:d}); return d; })
   .finally(()=>{ inflightRef.current.delete(url); });
  inflightRef.current.set(url,job); return job;
 },[]);
 // Agla page scroll end se pehle hi peeche load: user rukay baghair aage barhta hai.
 const prefetchNext=useCallback((key:string,offset:number,more:boolean)=>{
  // Agle 2 page pehle se tayyar: scroll par skeleton dikhe hi na.
  // Data Saver par bhi — payload ~3KB hai, images prefetch nahi hotin.
  if(!more) return;
  const general=phaseRef.current==="general"||mainDoneRef.current;
  for(const off of [offset,offset+PAGE_SIZE]){
   const k=`${key}|${general?1:0}|${off}`;
   if(!prefetchRef.current.has(k))
    prefetchRef.current.set(k,fetchPage(buildUrl(off,general)).catch(()=>null));
  }
  if(prefetchRef.current.size>12) prefetchRef.current.clear();
 },[buildUrl,fetchPage,PAGE_SIZE]);
 const applyPage=useCallback((d:any,append:boolean,fromCache=false)=>{
  const incoming=personalized&&personal?sortByScore(d.products||[],personal):(d.products||[]);
  if(!append) seenRef.current=new Set();
  const fresh=uniq(incoming).filter((x:any)=>!seenRef.current.has(x.id));
  fresh.forEach((x:any)=>seenRef.current.add(x.id));
  setProducts(prev=>append?uniq([...prev,...fresh]):fresh);
  const no=d.nextOffset??PAGE_SIZE;
  setNextOffset(no); nextOffsetRef.current=no;
  if(typeof d.total==="number") totalRef.current=d.total;
  // Cache ka purana hasMore=false feed band nahi karega: khatam sirf
  // fresh API jawab se pakka hota hai. Total baaki ho to hasMore true.
  let more=fromCache?true:(!!d.hasMore||(totalRef.current>0&&no<totalRef.current));
  // Finite tab/personal feed khatam, lekin general catalog baaki hai:
  // exhausted NAHI — agla load general feed se judega.
  if(!more&&!fromCache&&canGeneral&&phaseRef.current==="main"){
   mainDoneRef.current=true; more=true;
  }
  setHasMore(more); hasMoreRef.current=more;
  setExhausted(!fromCache&&!more);
  if(d.categories?.length) setCats(d.categories);
  return {nextOffset:no,hasMore:more,fresh:fresh.length};
 },[PAGE_SIZE,personalized,personal,canGeneral]);
 useEffect(()=>{
  if(!personalReady) return; // local interests pehle, phir feed — double load nahi
  const key=paramsKey; queryKeyRef.current=key; prefetchRef.current.clear();
  phaseRef.current="main"; mainDoneRef.current=false; generalOffsetRef.current=0;
  setLoadMoreErr(false);
  // Cache se pehle products foran (skeleton sirf pehli dafa), fresh peeche aata hai.
  let cached:any=null;
  try{ cached=JSON.parse(localStorage.getItem(`ms-feed:${key}`)||sessionStorage.getItem(`ms-feed:${key}`)||"null");
   // Cached products FORAN (skeleton sirf pehli dafa): 1 din tak purana
   // page pehle dikhta hai, fresh jawab peeche aa kar badal deta hai.
   if(cached&&Date.now()-(cached.at||0)>86_400_000) cached=null;
   // Exact cache na ho to koi bhi purana feed/home flash seed: error
   // screen kabhi nahi jab kuch dikhane ko ho, fresh peeche aata hai.
   if(!cached?.products?.length){
    for(let i=0;i<localStorage.length&&!cached?.products?.length;i++){
     const k=localStorage.key(i)||"";
     if(k.startsWith("ms-feed:")||k.startsWith("ms-feed-url:")){
      const v=JSON.parse(localStorage.getItem(k)||"null");
      if(v?.products?.length) cached={...v,seedLocal:true}; } }
    if(!cached?.products?.length){
     const h=JSON.parse(localStorage.getItem("ms-home")||"null");
     if(h?.data?.flash?.length) cached={products:h.data.flash,seedLocal:true}; }
   } }catch{}
  if(cached?.products?.length){
   const r=applyPage(cached,false,true); setLoading(false);
   setLoadErr(!!cached.seedLocal); // seed hai to slow patti, fresh aane par hat jayegi
   if(!cached.seedLocal) prefetchNext(key,r.nextOffset,r.hasMore);
  } else setLoading(true);
  const delay=q.trim()?300:0; // typing par debounce, feed/category foran
  const t=setTimeout(()=>{
   fetchPage(buildUrl(0)).then(d=>{
    if(queryKeyRef.current!==key) return;
    if(d.seed){ // backend seed snapshot: dikhao, asal ke liye khud retry
     if(d.products?.length) applyPage(d,false,true);
     setLoading(false); setLoadErr(true); return; }
    // Khaali jawab par purane products na urao (No products flash bug):
    // cache/products mojood hon to wahi rehne do, settled bhi na karo.
    if(!(d.products||[]).length&&cached?.products?.length){ setLoading(false); return; }
    const r=applyPage(d,false); setLoading(false); setLoadErr(false); setSettledKey(key);
    try{ const saved=JSON.stringify(
     {at:Date.now(),products:(d.products||[]).slice(0,PAGE_SIZE),nextOffset:r.nextOffset,
      hasMore:r.hasMore,total:d.total,categories:d.categories||[]});
     localStorage.setItem(`ms-feed:${key}`,saved);
     sessionStorage.setItem(`ms-feed:${key}`,saved); }catch{}
    // Pehla page duplicate/filter se kam reh gaya aur aage aur hai to
    // aglay pages khud lao, rukna nahi.
    if(r.fresh<PAGE_SIZE&&r.hasMore) loadMoreRef.current?.();
    prefetchNext(key,r.nextOffset,r.hasMore);
   }).catch(()=>{ if(queryKeyRef.current===key){
     setLoading(false); setLoadErr(true); } }); // products hon to wahi + patti
  },delay);
  return ()=>clearTimeout(t);
 },[paramsKey,refreshTick,personalReady]); // eslint-disable-line
 const loadMoreRef=useRef<(()=>Promise<void>)|null>(null);
 const loadMore=useCallback(async()=>{
  if(loadingMoreRef.current||!hasMoreRef.current||imgResults) return;
  const key=queryKeyRef.current;
  loadingMoreRef.current=true; setLoadingMore(true); setLoadMoreErr(false);
  try{
   // Duplicate/kam page par scroll na ruke: aglay pages khud lao jab
   // tak page bhar na jaye ya asal total khatam na ho. Seen set ref
   // mein hai, purani products closure par bharosa nahi.
   let got=0;
   for(let attempt=0;attempt<25;attempt++){
    // Main (finite) feed khatam: general feed par switch, offset 0 se.
    if(mainDoneRef.current&&phaseRef.current==="main"){
     phaseRef.current="general"; generalOffsetRef.current=0;
     nextOffsetRef.current=0; setNextOffset(0); totalRef.current=0;
    }
    const general=phaseRef.current==="general";
    const offset=general?generalOffsetRef.current:nextOffsetRef.current;
    const pre=prefetchRef.current.get(`${key}|${general?1:0}|${offset}`);
    const d=(pre ? await pre : null) || await fetchPage(buildUrl(offset,general));
    if(!d) throw new Error("load");
    if(queryKeyRef.current!==key) return;
    const r=applyPage(d,true);
    got+=r.fresh;
    if(general) generalOffsetRef.current=r.nextOffset;
    prefetchNext(key,general?generalOffsetRef.current:r.nextOffset,r.hasMore);
    if(!r.hasMore||got>=PAGE_SIZE||r.nextOffset<=offset) break;
   }
  }catch{ if(queryKeyRef.current===key) setLoadMoreErr(true); }
  finally{ loadingMoreRef.current=false; setLoadingMore(false); }
 },[buildUrl,fetchPage,applyPage,prefetchNext,imgResults,PAGE_SIZE]);
 loadMoreRef.current=loadMore;
 // Infinite scroll: end se 1400px pehle hi agla page judna shuru.
 useEffect(()=>{
  const el=sentinelRef.current; if(!el) return;
  const ob=new IntersectionObserver(es=>{ if(es.some(e=>e.isIntersecting)) loadMore(); },
   {rootMargin:dataSaver?"1600px 0px":"2600px 0px"});
  ob.observe(el); return ()=>ob.disconnect();
 },[loadMore,products.length,hasMore,dataSaver,loading,loadingMore,exhausted]);
 // Kam/duplicate page ke baad sentinel screen par hi rehta hai aur
 // observer dobara fire nahi hota: khud check karke agla page lao.
 // Brand filter se shown kam hon tab bhi yahi fill karega.
 useEffect(()=>{ if(loading||loadingMore||!hasMore||loadMoreErr||imgResults) return;
  const el=sentinelRef.current; if(!el) return;
  if(el.getBoundingClientRect().top<window.innerHeight+(dataSaver?1600:2600)) loadMore();
 },[loading,loadingMore,hasMore,loadMoreErr,imgResults,products.length,shownProducts.length,loadMore,dataSaver]);
 // Fresh sync (app khula/tab wapas/online): upar hon to feed fresh
 // la kar UI badlo, deep scroll par user ki jagah na hilao.
 useEffect(()=>{ const onSync=()=>{ if(window.scrollY<1200) setRefreshTick(x=>x+1); };
  window.addEventListener("ms:fresh-sync",onSync);
  return ()=>window.removeEventListener("ms:fresh-sync",onSync); },[]);
 // Error aa bhi jaye to khud dobara try: user ko Try again na dabana pade.
 const retryNRef=useRef(0);
 useEffect(()=>{ if(!loadMoreErr&&!loadErr){ retryNRef.current=0; return; }
  const delay=Math.min(30_000,5_000*2**retryNRef.current); retryNRef.current++;
  const t=setTimeout(()=>{ if(loadMoreErr) loadMore();
   else setRefreshTick(x=>x+1); },delay);
  return ()=>clearTimeout(t); },[loadMoreErr,loadErr,loadMore,refreshTick]);
 useEffect(()=>{
  try{ const cachedHome=JSON.parse(localStorage.getItem("ms-home")||sessionStorage.getItem("ms-home")||"null");
   if(cachedHome&&Date.now()-(cachedHome.at||0)<86_400_000) setHome(cachedHome.data); }catch{}
  const loadHome=()=>fetch("/api/home").then(r=>r.json()).then(d=>{ setHome(d);
   try{ const saved=JSON.stringify({at:Date.now(),data:d});
    localStorage.setItem("ms-home",saved); sessionStorage.setItem("ms-home",saved); }catch{} }).catch(()=>{});
  // Products pehle, sections baad mein — khaas kar slow net par.
  const idle=(window as any).requestIdleCallback;
  if(idle) idle(loadHome,{timeout:dataSaver?2500:1200}); else setTimeout(loadHome,dataSaver?900:0);
  try{ setRecent(JSON.parse(localStorage.getItem("museshop-recent")||"[]"));
       const vw=uniq(JSON.parse(localStorage.getItem("ms-recent-viewed")||"[]"));
       setViewed(vw);
       // Recently viewed ki qeemat asal dobara check — purani saved
       // qeemat feed/detail se alag na dikhe (rate audit).
       if(vw.length) Promise.all(vw.slice(0,12).map((v:any)=>
         fetch(`/api/products?id=${encodeURIComponent(v.id)}`).then(r=>r.json())
           .then(d=>d.product?{...v,priceCents:d.product.priceCents,
             compareAtCents:d.product.compareAtCents}:v).catch(()=>v)))
         .then(fresh=>{ setViewed(fresh);
           try{localStorage.setItem("ms-recent-viewed",JSON.stringify(fresh));}catch{} });
       setCollected(localStorage.getItem("ms-coupon")||""); }catch{}
  try{ setPersonal(readInterests()); }catch{}
  setPersonalReady(true); },[]); // eslint-disable-line
 // Retention sections — sab local history se, server par personal data nahi.
 useEffect(()=>{ if(!personalReady) return; let live=true;
  const idle=(fn:()=>void)=>{ const ric=(window as any).requestIdleCallback;
   if(ric) ric(fn,{timeout:2500}); else setTimeout(fn,600); };
  idle(()=>{
   const first=viewed[0];
   if(first){ const kw=(first.category&&first.category!=="Museshop")
     ?first.category:(first.name||"").split(/\s+/).slice(0,3).join(" ");
    if(kw) fetchPage(`/api/products?q=${encodeURIComponent(kw)}&limit=16&offset=0`)
     .then(d=>{ if(live) setBecause((d.products||[])
       .filter((x:any)=>!viewed.some((v:any)=>v.id===x.id)).slice(0,12)); }).catch(()=>{}); }
   const catKw=personal?.categories?.[0]||personal?.keyword;
   if(catKw) fetchPage(`/api/products?q=${encodeURIComponent(catKw)}&sort=new&limit=16&offset=0`)
    .then(d=>{ if(live) setNewInCats(uniq(d.products||[])
      .filter((x:any)=>!viewed.some((v:any)=>v.id===x.id)).slice(0,12)); }).catch(()=>{});
   // Wishlist price drops: asal qeemat dobara check, kam ho tabhi section.
   const wish=(wishItems||[]).slice(0,6);
   if(wish.length&&!dataSaver) Promise.all(wish.map((w:any)=>
     fetch(`/api/products?id=${encodeURIComponent(w.id)}`).then(r=>r.json())
      .then(d=>d.product&&d.product.priceCents<w.priceCents
        ?{...d.product,savedPriceCents:w.priceCents}:null).catch(()=>null)))
    .then(list=>{ if(live) setPriceDrops(list.filter(Boolean)); });
  });
  return ()=>{live=false;};
 },[personalReady]); // eslint-disable-line
 useEffect(()=>{ if(q.trim().length<2){setSuggest([]);setSugCats([]);setSugTerms([]);return;}
  const t=setTimeout(()=>{ suggestAbortRef.current?.abort();
   const ac=new AbortController(); suggestAbortRef.current=ac;
   fetch(`/api/products?q=${encodeURIComponent(q)}&limit=6&offset=0`,{signal:ac.signal})
   .then(r=>r.json()).then(d=>{ setSuggest(d.products||[]);
     // AI/smart suggestions + top searches jo likhe hue se milen.
     const typed=q.trim().toLowerCase();
     const topMatch=(topSearches||[]).map((t:any)=>t.term)
      .filter((t:string)=>t.toLowerCase().includes(typed)&&t.toLowerCase()!==typed);
     setSugTerms([...new Set([...(d.suggestions||[]),...topMatch])]
      .filter((t:string)=>t.toLowerCase()!==typed).slice(0,5)); }).catch(()=>{});
   fetch(`/api/categories?q=${encodeURIComponent(q.trim())}&limit=5`,{signal:ac.signal})
   .then(r=>r.json()).then(d=>setSugCats(d.categories||[])).catch(()=>{}); },250);
  return ()=>clearTimeout(t); },[q]);
 // Nayi search par purana brand filter chhup kar results kam na kare.
 useEffect(()=>{ setBrand(""); },[q,cat,catId]);
 const banners=home?.banners||[];
 useEffect(()=>{ if(banners.length<2||dataSaver)return;
  const id=setInterval(()=>setBanner(b=>(b+1)%banners.length),4000);
  return ()=>clearInterval(id); },[banners.length,dataSaver]);
 useEffect(()=>{ const upd=()=>{ const now=new Date(); const end=new Date(now);
   end.setHours(23,59,59,999); const ms=Math.max(0,end.getTime()-now.getTime());
   const h=Math.floor(ms/3.6e6),m=Math.floor(ms%3.6e6/6e4),s=Math.floor(ms%6e4/1e3);
   setCountdown(`${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`); };
  upd(); const id=setInterval(upd,1000); return ()=>clearInterval(id); },[]);
 // Top searches asal search log se — home chips aur search dropdown dono.
 useEffect(()=>{ let on=true;
  fetch("/api/top-searches?limit=10").then(r=>r.json())
   .then(d=>{ if(on&&Array.isArray(d.top)) setTopSearches(d.top); }).catch(()=>{});
  return ()=>{ on=false; }; },[]);
 const saveRecent=(v:string)=>{ const t=v.trim(); if(!t)return;
  const next=[t,...recent.filter(x=>x.toLowerCase()!==t.toLowerCase())].slice(0,8);
  setRecent(next); try{localStorage.setItem("museshop-recent",JSON.stringify(next))}catch{} };
 const pickCat=(name:string,id="")=>{ setCat(name); setCatId(id); setQ("");
  document.getElementById("feed")?.scrollIntoView({behavior:"smooth"}); };
 const collect=(code:string)=>{ setCollected(code);
  try{localStorage.setItem("ms-coupon",code); navigator.clipboard?.writeText(code);}catch{} };
 const chips=useMemo(()=>[
  cat&&{label:`Category: ${cat}`,clear:()=>{setCat("");setCatId("");}},
  max&&{label:`Under $${max}`,clear:()=>setMax(0)},
  minP&&{label:`Over $${minP}`,clear:()=>setMinP(0)},
  minRating&&{label:`${minRating}★ & up`,clear:()=>setMinRating(0)},
  minDiscount&&{label:`${minDiscount}%+ off`,clear:()=>setMinDiscount(0)},
  brand&&{label:`Brand: ${brand}`,clear:()=>setBrand("")},
 ].filter(Boolean) as {label:string;clear:()=>void}[],[cat,max,minP,minRating,minDiscount,brand]);
 const clearAllFilters=()=>{setCat("");setCatId("");setMax(0);setMinP(0);setMinRating(0);setMinDiscount(0);setBrand("");};
 const clearPhoto=()=>{ setImgResults(null); setImgSimilar([]); setImgKeyword("");
  imgNextRef.current=0; imgHasMoreRef.current=false; imgSeenRef.current=new Set(); };
 // "More like this" ke aglay pages: keyword text search, exact photo
 // matches aur pehle dikhe products duplicate nahi aate.
 const loadMoreSimilar=useCallback(async()=>{
  if(imgLoadingRef.current||!imgHasMoreRef.current||!imgKeyword) return;
  imgLoadingRef.current=true; setImgLoadingMore(true);
  try{
   let got=0;
   for(let attempt=0;attempt<8&&got<PAGE_SIZE&&imgHasMoreRef.current;attempt++){
    const offset=imgNextRef.current;
    const d=await fetchJsonRetry(
     `/api/products?q=${encodeURIComponent(imgKeyword)}&limit=${PAGE_SIZE}&offset=${offset}`,
     {attempts:5,timeoutMs:20_000});
    const fresh=uniq(d.products||[]).filter((x:any)=>!imgSeenRef.current.has(x.id));
    fresh.forEach((x:any)=>imgSeenRef.current.add(x.id));
    if(fresh.length) setImgSimilar(prev=>uniq([...prev,...fresh]));
    got+=fresh.length;
    imgNextRef.current=d.nextOffset??(offset+PAGE_SIZE);
    imgHasMoreRef.current=!!d.hasMore&&imgNextRef.current>offset;
   }
  }catch{ setTimeout(()=>loadMoreSimilar(),10_000); /* slow net: khud dobara try */ }
  finally{ imgLoadingRef.current=false; setImgLoadingMore(false); }
 },[imgKeyword,PAGE_SIZE]);
 useEffect(()=>{
  const el=imgSentinelRef.current; if(!el||!imgResults) return;
  const ob=new IntersectionObserver(es=>{ if(es.some(e=>e.isIntersecting)) loadMoreSimilar(); },
   {rootMargin:dataSaver?"1600px 0px":"2600px 0px"});
  ob.observe(el); return ()=>ob.disconnect();
 },[loadMoreSimilar,imgResults,imgSimilar.length,dataSaver]);
 // Image search: photo browser mein chhoti (supplier limit 100KB), server save nahi.
 const onPhoto=async(file:File)=>{
  setImgBusy(true); setImgErr(""); clearPhoto();
  try{
   if(!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Only JPG, PNG or WebP photos work.");
   const bmp=await createImageBitmap(file);
   const scale=Math.min(1,800/Math.max(bmp.width,bmp.height));
   const canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.round(bmp.width*scale));
   canvas.height=Math.max(1,Math.round(bmp.height*scale));
   canvas.getContext("2d")?.drawImage(bmp,0,0,canvas.width,canvas.height);
   let blob:Blob|null=null;
   for(const quality of [0.82,0.65,0.5,0.38]){
    blob=await new Promise(r=>canvas.toBlob(r,"image/jpeg",quality));
    if(blob&&blob.size<=95*1024) break;
   }
   if(!blob||blob.size>110*1024) throw new Error("Photo is too large. Try a smaller photo.");
   const form=new FormData(); form.append("image",blob,"photo.jpg");
   const r=await fetch("/api/image-search",{method:"POST",body:form});
   const d=await r.json().catch(()=>({}));
   if(!r.ok) throw new Error(d.error||"Image search failed. Please try again.");
   const exact=uniq(d.products||[]);
   imgSeenRef.current=new Set(exact.map((x:any)=>x.id));
   const similar=uniq(d.similar||[]).filter((x:any)=>!imgSeenRef.current.has(x.id));
   similar.forEach((x:any)=>imgSeenRef.current.add(x.id));
   setImgResults(exact); setImgSimilar(similar); setImgKeyword(d.keyword||"");
   imgNextRef.current=d.nextOffset||PAGE_SIZE; imgHasMoreRef.current=!!d.hasMore&&!!d.keyword;
   document.getElementById("feed")?.scrollIntoView({behavior:"smooth"});
  }catch(e:any){ setImgErr(e?.message||"Image search failed."); }
  setImgBusy(false);
 };
 const startVoice=()=>{
  const SR=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
  if(!SR) return;
  const rec=new SR(); rec.lang="en-US"; rec.interimResults=false;
  setVoiceOn(true);
  rec.onresult=(e:any)=>{ const text=e.results?.[0]?.[0]?.transcript||"";
    if(text){ setQ(text); saveRecent(text); } };
  rec.onend=()=>setVoiceOn(false); rec.onerror=()=>setVoiceOn(false);
  try{rec.start();}catch{setVoiceOn(false);}
 };
 const voiceSupported=typeof window!=="undefined"&&
  !!((window as any).SpeechRecognition||(window as any).webkitSpeechRecognition);
 const hSection=(title:string,items:any[],extra?:any,order=5)=>{ const list=uniq(items); return list.length>0&&
  <section style={{order}} id={`sec-${title.toLowerCase().replace(/[^a-z0-9]+/g,"-")}`} className="mt-5"><h2 className="font-black text-base flex items-center gap-1.5">
   <Sparkles size={17} className="text-violet-600"/>{title}</h2>
   <div className="mt-2 flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
    {list.map((p:any)=><Link key={p.id} href={`/product/${p.id}`} className="shrink-0 w-32">
     <span className="relative block rounded-2xl overflow-hidden bg-zinc-50">
      <img src={dataSaver?thumb(p.imageUrl,200,60):thumb(p.imageUrl,350,70)} alt={p.name} width={350} height={350} loading="lazy" decoding="async" className="w-full aspect-square object-cover"/>
      {extra&&extra(p)}</span>
     <span className="block mt-1.5 text-[11px] font-medium line-clamp-2">{p.name}</span>
     <span className="flex items-center gap-1 text-[11px] text-amber-500 font-bold">
      <Star size={11} fill="currentColor"/>{p.rating}
      <span className="text-zinc-400 font-normal">{p.soldCount?`· ${Number(p.soldCount).toLocaleString()} sold`:""}</span></span>
     <span className="block text-sm font-black text-rose-600">{fmt(p.priceCents)}
      {p.savedPriceCents&&<s className="ml-1 text-[11px] text-zinc-400 font-normal">{fmt(p.savedPriceCents)}</s>}</span>
    </Link>)}
   </div></section>; };
 // Home sections ki tartib interest se: cart/price-drop sab se upar
 // (asal niyat), phir personal, naya user ho to flash/categories pehle.
 const hasInterest=!!personal?.keyword||viewed.length>0;
 const secOrder={
   cart:0,
   drops:priceDrops.length?1:6,
   because:hasInterest?2:7,
   flash:hasInterest?4:1,
   categories:hasInterest?5:2,
   vouchers:hasInterest?6:3,
   newIn:hasInterest?3:8,
   recent:9,
 };
 const shortcuts=[
  {label:"Flash Sale",icon:Zap,cls:"bg-rose-50 text-rose-600",href:"/deals"},
  {label:"Free Delivery",icon:Truck,cls:"bg-emerald-50 text-emerald-600",href:"/free-delivery"},
  {label:"Free Delivery",icon:Truck,cls:"bg-emerald-50 text-emerald-600",go:()=>{setFeed("fast");document.getElementById("feed")?.scrollIntoView({behavior:"smooth"});}},
  {label:"Vouchers",icon:TicketPercent,cls:"bg-amber-50 text-amber-600",href:"/deals#vouchers"},
  {label:"Categories",icon:LayoutGrid,cls:"bg-violet-50 text-violet-600",href:"/categories"},
  {label:"Track Order",icon:PackageSearch,cls:"bg-sky-50 text-sky-600",href:"/track"},
  {label:"Wishlist",icon:Heart,cls:"bg-pink-50 text-pink-600",href:"/wishlist"},
 ];
 return <div>
  {/* Sticky search */}
  <section className="sticky top-14 z-30 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2.5 search-bar">
   <div className="flex gap-2">
    <div className="relative flex-1">
     <label className="flex items-center gap-2 bg-white rounded-full pl-4 pr-1 h-11 border-2 border-violet-500/70">
      <Search size={18} className="text-violet-600 shrink-0"/>
      <input value={q} onChange={e=>{setQ(e.target.value);setShowSug(true);}}
       onFocus={()=>setShowSug(true)} onBlur={()=>setTimeout(()=>setShowSug(false),200)}
       onKeyDown={e=>{if(e.key==="Enter"&&q.trim()){saveRecent(q);window.location.href=`/search?q=${encodeURIComponent(q.trim())}`;}}}
       aria-label="Search products" autoComplete="off" placeholder="Search products, brands and deals…" className="w-full outline-none text-sm bg-transparent min-w-0"/>
      <button type="button" aria-label="Search by photo" title="Search by photo"
       onClick={()=>fileRef.current?.click()} className="p-1.5 text-violet-600 shrink-0">
       <Camera size={19}/></button>
      {voiceSupported&&<button type="button" aria-label="Voice search" title="Voice search"
       onClick={startVoice} className={`p-1.5 shrink-0 ${voiceOn?"text-rose-600 animate-pulse":"text-violet-600"}`}>
       <Mic size={19}/></button>}
      <button onClick={()=>{ if(q.trim()){ saveRecent(q);
         window.location.href=`/search?q=${encodeURIComponent(q.trim())}`; }
         setShowSug(false); }}
       className="grad text-white text-sm font-black rounded-full h-9 px-4 shrink-0">Search</button></label>
     <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
      onChange={e=>{const f=e.target.files?.[0]; if(f)onPhoto(f); e.target.value="";}}/>
     {showSug&&<div className="absolute left-0 right-0 top-12 z-30 bg-white rounded-2xl shadow-2xl border border-violet-50 overflow-hidden">
      {sugCats.map((c:any)=><Link key={`cat-${c.id}`}
       href={`/category?name=${encodeURIComponent(c.name)}&id=${encodeURIComponent(c.id)}`}
       className="flex items-center gap-3 px-3 py-2 hover:bg-violet-50">
       <LayoutGrid size={16} className="text-violet-600 shrink-0"/>
       <span className="flex-1 text-sm font-semibold line-clamp-1">{c.name}</span>
       <span className="text-[11px] font-bold text-zinc-400">Category</span></Link>)}
      {sugTerms.length>0&&<div className="px-3 py-2 flex flex-wrap gap-1.5 border-b border-violet-50">
       {sugTerms.map(t=><button key={t}
        onClick={()=>{saveRecent(t);window.location.href=`/search?q=${encodeURIComponent(t)}`;}}
        className="rounded-full bg-violet-50 px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1">
        <Search size={11}/>{t}</button>)}</div>}
      {suggest.map((p:any)=><Link key={p.id} href={`/product/${p.id}`} className="flex items-center gap-3 px-3 py-2 hover:bg-violet-50">
       <img src={thumb(p.imageUrl,160)} alt="" loading="lazy" decoding="async" className="w-10 h-10 rounded-xl object-cover bg-zinc-50"/>
       <span className="flex-1 text-sm font-medium line-clamp-1">{p.name}</span><b className="text-sm">{fmt(p.priceCents)}</b></Link>)}
      {q.trim().length>=2&&<button className="w-full px-3 py-2 text-left text-xs font-bold text-violet-700 hover:bg-violet-50"
       onClick={()=>{saveRecent(q);
         window.location.href=`/search?q=${encodeURIComponent(q.trim())}`;}}>See all results for “{q}”</button>}
      {q.trim().length<2&&<div className="p-3">
       {recent.length>0&&<><p className="text-xs font-black text-zinc-500 flex items-center gap-1"><Clock size={12}/>Search history</p>
        <div className="mt-2 flex flex-wrap gap-1.5">{recent.map(t=>
         <button key={t} onClick={()=>{setQ(t);setShowSug(false);}} className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold">{t}</button>)}</div></>}
       <p className="mt-3 text-xs font-black text-zinc-500 flex items-center gap-1"><TrendingUp size={12}/>Top searches</p>
       <div className="mt-2 flex flex-wrap gap-1.5">{(topSearches.length?topSearches.map(t=>t.term):["hoodie","t-shirt","mug","watch","bag","phone","earbuds","shoes"]).map((t,i)=>
        <button key={t} onClick={()=>{saveRecent(t);window.location.href=`/search?q=${encodeURIComponent(t)}`;}} className="rounded-full border border-violet-100 px-3 py-1 text-xs font-semibold capitalize"><b className={i<3?"text-rose-600":"text-zinc-400"}>{i+1}</b> {t}</button>)}</div>
      </div>}
     </div>}
    </div>
    <button onClick={()=>setOpen(true)} aria-label="Filters"
     className="h-11 w-11 sm:w-auto sm:px-4 rounded-full bg-zinc-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0">
     <SlidersHorizontal size={16}/><span className="hidden sm:inline">Filters</span>
     {chips.length>0&&<span className="bg-white text-zinc-900 rounded-full px-1.5 text-xs">{chips.length}</span>}</button>
   </div>
  </section>

  {!searching&&topSearches.length>0&&<div className="mt-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar" aria-label="Top searches">
   <span className="shrink-0 text-xs font-black text-zinc-500 flex items-center gap-1"><TrendingUp size={12}/>Top searches</span>
   {topSearches.map((t,i)=>
    <button key={t.term} onClick={()=>{saveRecent(t.term);window.location.href=`/search?q=${encodeURIComponent(t.term)}`;}}
     className="shrink-0 rounded-full bg-white border border-violet-100 px-3 py-1.5 text-xs font-semibold capitalize">
     <b className={i<3?"text-rose-600":"text-zinc-400"}>{i+1}</b> {t.term}</button>)}
  </div>}

  {(imgBusy||imgErr||imgResults)&&<section className="mt-3 bg-white rounded-2xl border border-violet-100 p-3 flex items-center gap-3">
   <Camera size={18} className="text-violet-600 shrink-0"/>
   <p className="flex-1 text-sm font-semibold">{imgBusy?"Searching by your photo…"
     :imgErr?imgErr:imgResults?.length?"Matches for your photo":"No matches for this photo. Try a clearer product photo."}</p>
   {imgResults&&<button onClick={clearPhoto} className="text-xs font-black text-violet-700 underline shrink-0">Clear</button>}
  </section>}

  {!searching&&!imgResults&&<>
  {/* Sale banner carousel — asal deals se */}
  {!dataSaver&&banners.length>0&&<section className="mt-2 relative rounded-3xl overflow-hidden h-36 sm:h-48 bg-zinc-900">
   {banners.map((b:any,i:number)=><button key={i} onClick={()=>pickCat(b.category)}
    className={`absolute inset-0 text-left transition-opacity duration-700 ${i===banner?"opacity-100":"opacity-0 pointer-events-none"}`}>
    <img src={thumb(b.imageUrl,480,70)} alt="" fetchPriority={i===0?"high":"auto"} decoding="async" className="absolute inset-0 w-full h-full object-cover opacity-70"/>
    <span className="absolute inset-0 bg-gradient-to-r from-violet-900/85 via-violet-900/40 to-transparent"/>
    <span className="relative block p-5 sm:p-7 text-white">
     <span className="text-[11px] font-black tracking-widest uppercase bg-rose-600 rounded-md px-2 py-0.5">Sale</span>
     <span className="block mt-2 text-xl sm:text-3xl font-black line-clamp-1">{b.title}</span>
     {b.discount>0&&<span className="block mt-1 text-sm font-bold">Up to {b.discount}% off · Delivery fee added at checkout</span>}
     <span className="mt-2 inline-flex items-center gap-1 text-xs font-black underline">Shop now <ChevronRight size={13}/></span>
    </span></button>)}
   <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
    {banners.map((_:any,i:number)=><button key={i} aria-label={`Banner ${i+1}`} onClick={()=>setBanner(i)}
     className={`h-1.5 rounded-full transition-all ${i===banner?"w-5 bg-white":"w-1.5 bg-white/50"}`}/>)}</div>
  </section>}

  {/* Service strip */}
  <section className="mt-3 bg-white rounded-2xl border border-violet-50 grid grid-cols-3 divide-x divide-violet-50 text-center">
   {[[ShieldCheck,"Safe Payment"],[Truck,"Delivery fee added at checkout"],[RotateCcw,"Easy Refund"]].map(([Icon,label]:any)=>
    <div key={label} className="py-2.5 flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black">
     <Icon size={15} className="text-violet-600"/>{label}</div>)}
  </section>

  {currency!=="USD"&&<p className="mt-2 text-center text-[11px] text-zinc-500">
   Prices in {currency} for {countryName}{fxStale?" (exchange rate may be a few days old)":""} · checkout in USD · delivery included</p>}

  {/* Icon shortcuts */}
  <section className="mt-4 grid grid-cols-6 gap-1 sm:gap-2">
   {shortcuts.map(s=>{ const Icon=s.icon; const inner=<>
     <span className={`mx-auto w-11 h-11 sm:w-13 sm:h-13 rounded-2xl grid place-items-center ${s.cls}`}><Icon size={21}/></span>
     <span className="block mt-1 text-[10px] sm:text-xs font-bold leading-tight">{s.label}</span></>;
    return s.href?<Link key={s.label} href={s.href} className="text-center">{inner}</Link>
     :<button key={s.label} onClick={s.go} className="text-center">{inner}</button>; })}
  </section>

  <div className="flex flex-col">
  {/* Continue shopping — cart chhoda ho to yaad dilao, asal items */}
  {cart.length>0&&<section style={{order:secOrder.cart}} className="mt-5 bg-white rounded-3xl border border-violet-100 p-3 sm:p-4">
   <div className="flex items-center gap-2 flex-wrap">
    <h2 className="font-black text-base flex items-center gap-1.5">
     <ShoppingCart size={17} className="text-violet-600"/>Continue shopping</h2>
    <span className="text-xs font-semibold text-zinc-500">Your cart is waiting for you</span>
    <Link href="/checkout" className="ml-auto text-xs font-black text-violet-700 inline-flex items-center">
     Go to checkout <ChevronRight size={13}/></Link></div>
   <div className="mt-3 flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
    {cart.map((p:any)=><Link key={p.id+(p.skuId||"")} href={`/product/${p.id}`} className="shrink-0 w-28">
     <img src={dataSaver?thumb(p.imageUrl,200,60):thumb(p.imageUrl,350,70)} alt={p.name} width={350} height={350} loading="lazy" decoding="async" className="w-full aspect-square object-cover rounded-2xl bg-zinc-50"/>
     <span className="block mt-1 text-[11px] font-medium line-clamp-1">{p.name}</span>
     <span className="block text-xs font-black text-rose-600">{fmt(p.priceCents)}
      <span className="text-zinc-400 font-normal"> × {p.qty}</span></span></Link>)}
   </div></section>}
  {viewed[0]&&hSection(`Because you viewed ${(viewed[0].category&&viewed[0].category!=="Museshop")?viewed[0].category:"similar products"}`,because,undefined,secOrder.because)}
  {hSection("Price drops in your wishlist",priceDrops,
   (p:any)=><span className="absolute top-1.5 left-1.5 bg-emerald-600 text-white text-[10px] font-black rounded-md px-1.5 py-0.5">Price dropped</span>,secOrder.drops)}
  {/* Vouchers — asal coupons hon tabhi */}
  {(home?.coupons||[]).length>0&&<section style={{order:secOrder.vouchers}} id="vouchers" className="mt-5 scroll-mt-32">
   <h2 className="font-black text-base flex items-center gap-1.5"><TicketPercent size={18} className="text-amber-600"/>Vouchers for you</h2>
   <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar pb-1">
    {[...new Map(home.coupons.map((c:any)=>[c.code,c])).values()].map((c:any)=><div key={c.code}
     className="shrink-0 w-56 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-3 flex items-center gap-3">
     <div className="flex-1 min-w-0"><p className="font-black text-rose-600">{c.percent}% OFF</p>
      <p className="text-xs font-bold tracking-wide truncate">{c.code}</p>
      <p className="text-[11px] text-zinc-500">Apply at checkout</p></div>
     <button onClick={()=>collect(c.code)}
      className={`rounded-full px-3 h-8 text-xs font-black shrink-0 ${collected===c.code?"bg-emerald-600 text-white":"grad text-white"}`}>
      {collected===c.code?<span className="inline-flex items-center gap-1"><Check size={13}/>Collected</span>:"Collect"}</button>
    </div>)}
   </div></section>}

  {/* Flash sale — asal discount wale products */}
  {(home?.flash||[]).length>0&&<section style={{order:secOrder.flash}} id="flash" className="mt-5 bg-white rounded-3xl border border-rose-100 p-3 sm:p-4 scroll-mt-32">
   <div className="flex items-center gap-2 flex-wrap">
    <h2 className="font-black text-base flex items-center gap-1.5"><Zap size={18} className="text-rose-600" fill="currentColor"/>Flash Sale · Deals ending soon</h2>
    <span className="text-xs font-bold text-zinc-500">Ends tonight in</span>
    <span className="flex items-center gap-1" role="timer" aria-label={`Flash sale ends in ${countdown}`}>
     {(countdown||"--:--:--").split(":").map((part,i)=>
      <span key={i} className="flex items-center gap-1">
       {i>0&&<span className="font-black text-zinc-400">:</span>}
       <span className="bg-zinc-900 text-white text-xs font-black rounded-md px-1.5 py-0.5 tabular-nums min-w-7 text-center">{part}</span>
      </span>)}
    </span>
    <Link href="/deals"
     className="ml-auto text-xs font-black text-violet-700 inline-flex items-center">Shop more <ChevronRight size={13}/></Link>
   </div>
   {(()=>{ const ranges=[{min:5,max:9},{min:10,max:19},{min:20,max:29},{min:30,max:39},
     {min:40,max:49},{min:50,max:59},{min:60,max:69},{min:70,max:79},{min:80,max:95}]
     .filter(b=>(home.flash||[]).some((p:any)=>{ const d=disc(p); return d>=b.min&&d<=b.max; }));
    return ranges.length>0&&<div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar" aria-label="Discount percent">
     {ranges.map(b=><Link key={`${b.min}-${b.max}`}
       href={`/deals?minDiscount=${b.min}&maxDiscount=${b.max}`}
       className="shrink-0 rounded-full px-4 h-9 inline-flex items-center text-sm font-black border bg-rose-50 text-rose-700 border-rose-200">
       {b.min>=80?"80%+ off":`${b.min}–${b.max}% off`}</Link>)}
    </div>; })()}
   <div className="mt-3 flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
    {uniq(home.flash).filter((p:any)=>disc(p)>=5).sort((a:any,b:any)=>disc(b)-disc(a)).map((p:any)=><Link key={p.id} href={`/product/${p.id}`} className="shrink-0 w-32 sm:w-36">
     <span className="relative block rounded-2xl overflow-hidden bg-zinc-50">
      <img src={dataSaver?thumb(p.imageUrl,200,60):thumb(p.imageUrl,350,70)} alt={p.name} width={350} height={350} loading="lazy" decoding="async" className="w-full aspect-square object-cover"/>
      <span className="absolute top-1.5 left-1.5 bg-rose-600 text-white text-[10px] font-black rounded-md px-1.5 py-0.5">-{disc(p)}%</span></span>
     <span className="block mt-1.5 text-sm font-black text-rose-600">{fmt(p.priceCents)}
      <s className="ml-1 text-[11px] text-zinc-400 font-normal">{fmt(p.compareAtCents)}</s></span>
     <span className="flex items-center gap-1 text-[11px] text-amber-500 font-bold">
      <Star size={11} fill="currentColor"/>{p.rating}
      <span className="text-zinc-400 font-normal">{p.soldCount?`· ${Number(p.soldCount).toLocaleString()} sold`:""}</span></span>
    </Link>)}
   </div></section>}

  {/* Categories grid */}
  <section style={{order:secOrder.categories}} id="categories" className="mt-5 scroll-mt-32">
   <div className="flex items-center gap-2"><h2 className="font-black text-base flex items-center gap-1.5"><LayoutGrid size={18} className="text-violet-600"/>Categories</h2>
   <Link href="/categories" className="ml-auto text-xs font-black text-violet-700 inline-flex items-center">See all <ChevronRight size={13}/></Link></div>
   <div className="mt-3 grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-3">
    {(()=>{const seen=new Set<string>();
      const list=(home?.categories?.length?home.categories
        :cats.map((n:string)=>({name:n})))
       .map((c:any)=>({name:String(c.name||"").trim(),imageUrl:c.imageUrl}))
       .filter((c:any)=>{const k=c.name.toLowerCase().replace(/\s+/g,' ');
         if(!k||seen.has(k))return false;seen.add(k);return true;});
      // Interest wali categories pehle
      const fav=(personal?.categories||[]).map((c:string)=>c.toLowerCase());
      return list.sort((a:any,b:any)=>
        (fav.includes(b.name.toLowerCase())?1:0)-(fav.includes(a.name.toLowerCase())?1:0));
     })().slice(0,16).map((c:any)=>{
     const Icon=catIcon(c.name);
     return <button key={c.name} onClick={()=>pickCat(c.name)} className="text-center min-w-0">
      {c.imageUrl
       ?<span className="relative block w-full aspect-square rounded-2xl overflow-hidden border border-violet-100 shadow-sm bg-zinc-50">
         <img src={dataSaver?thumb(c.imageUrl,200,60):thumb(c.imageUrl,350,70)} alt=""
          loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover"/></span>
       :<span className="mx-auto w-full aspect-square max-w-[76px] rounded-2xl bg-white border border-violet-100 text-violet-600 grid place-items-center shadow-sm"><Icon size={24}/></span>}
      <span className="block mt-1.5 text-[10px] sm:text-[11px] font-bold leading-tight line-clamp-2">{c.name}</span>
     </button>; })}
   </div></section>

  {hSection(personal?.categories?.[0]?`New in ${personal.categories[0]}`:"New for you",newInCats,undefined,secOrder.newIn)}
  {/* Recently viewed */}
  {viewed.length>0&&<section style={{order:secOrder.recent}} className="mt-5">
   <h2 className="font-black text-base flex items-center gap-1.5"><Clock size={17} className="text-violet-600"/>Recently viewed</h2>
   <div className="mt-2 flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
    {viewed.map((p:any)=><Link key={p.id} href={`/product/${p.id}`} className="shrink-0 w-28">
     <img src={dataSaver?thumb(p.imageUrl,200,60):thumb(p.imageUrl,350,70)} alt={p.name} width={350} height={350} loading="lazy" decoding="async" className="w-full aspect-square object-cover rounded-2xl bg-zinc-50"/>
     <span className="block mt-1 text-[11px] font-medium line-clamp-1">{p.name}</span>
     <span className="block text-xs font-black text-rose-600">{fmt(p.priceCents)}</span></Link>)}
   </div></section>}
  </div>
  </>}

  {searching&&<div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar">
   <button onClick={()=>setOpen(true)}
    className="shrink-0 rounded-full px-4 h-9 text-sm font-black bg-zinc-900 text-white inline-flex items-center gap-1.5">
    <SlidersHorizontal size={14}/>Filter{chips.length?` (${chips.length})`:""}</button>
   <button onClick={()=>setSort(sort==="new"?"featured":"new")}
    className={`shrink-0 rounded-full px-4 h-9 text-sm font-black border ${sort==="new"?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`}>New Arrival</button>
   {(home?.coupons||[]).length>0&&<button
    onClick={()=>{const c=home.coupons[0]; collect(c.code);}}
    className="shrink-0 rounded-full px-4 h-9 text-sm font-black border bg-amber-50 border-amber-200 text-amber-800">
    Buy More, Save More · {home.coupons[0].percent}% voucher</button>}
   <button onClick={()=>setMinDiscount(minDiscount?0:30)}
    className={`shrink-0 rounded-full px-4 h-9 text-sm font-black border ${minDiscount?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`}>30%+ off</button>
  </div>}
  {/* Feed tabs / search sort tabs */}
  <div id="feed" className="mt-6 scroll-mt-32 flex items-center gap-2 overflow-x-auto no-scrollbar">
   {searching
    ?[["featured","Best Match"],["trending","Top Sales"],["price-asc","Price: Low"],["price-desc","Price: High"],["rating","Top Rated"]].map(([f,label])=>
     <button key={f} onClick={()=>setSort(f)}
      className={`shrink-0 rounded-full px-4 h-9 text-sm font-black border ${sort===f?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`}>{label}</button>)
    :[["foryou","For You",Sparkles],["new","New Arrivals",Clock],["mega","Mega Deals",BadgePercent],["fast","Fast Delivery",Truck],["top","Top Rated",Star],["under5","Under $5",Gift],["under10","Under $10",Gift]].map(([f,label,Icon]:any)=>
     <button key={f} onClick={()=>setFeed(f)}
      className={`shrink-0 rounded-full px-4 h-10 text-sm font-black border inline-flex items-center gap-1.5 ${feed===f?"bg-zinc-900 text-white border-zinc-900":"bg-white border-violet-100"}`}>
      <Icon size={15} className={feed===f?"text-amber-300":"text-rose-500"}/>{label}</button>)}
  </div>
  {personalized&&<p className="mt-3 text-xs font-semibold text-zinc-500 flex items-center gap-2 flex-wrap">
   <Sparkles size={13} className="text-violet-600"/>
   For You is based on your browsing on this device.
   <button className="underline font-black text-violet-700 min-h-10 px-1" onClick={()=>{
     try{localStorage.removeItem("museshop-recent");localStorage.removeItem("ms-recent-viewed");}catch{}
     setRecent([]); setViewed([]); setBecause([]); setNewInCats([]);
     setPersonal({weights:new Map(),keyword:"",categories:[],priceMedianCents:0,strength:0});}}>Reset</button></p>}
  {chips.length>0&&<div className="mt-3 flex gap-2 flex-wrap">
   {chips.map((c:any)=><button key={c.label} onClick={c.clear}
     className="text-xs bg-violet-100 text-violet-800 rounded-full px-3 py-1 font-semibold inline-flex items-center gap-1">
     {c.label}<X size={12}/></button>)}
   <button className="text-xs underline" onClick={clearAllFilters}>Clear all</button></div>}

  {searching&&searchedFor&&q.trim()&&searchedFor.toLowerCase()!==q.trim().toLowerCase()
   &&products.length>0&&<p className="mt-3 text-sm font-semibold text-zinc-500">
   Showing results for <b className="text-zinc-800">“{searchedFor}”</b> instead of “{q.trim()}”.</p>}
  {/* Masonry feed — photo search par pehle exact matches, phir
      "More like this" infinite scroll (keyword text search). */}
  {imgResults?<>
   {imgResults.length>0&&<>
    <h2 className="mt-5 font-black text-base flex items-center gap-1.5">
     <Camera size={17} className="text-violet-600"/>Matches for your photo</h2>
    <section className="mt-3 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
     {uniq(imgResults).map((p,i)=><Card key={p.id} p={p} i={i}/>)}
    </section></>}
   {(imgSimilar.length>0||imgLoadingMore)&&<>
    <h2 className="mt-7 font-black text-base flex items-center gap-1.5">
     <Sparkles size={17} className="text-violet-600"/>More like this</h2>
    <section className="mt-3 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
     {uniq(imgSimilar).map((p,i)=><Card key={p.id} p={p} i={i}/>)}
    </section></>}
   <div ref={imgSentinelRef} className="mt-4" aria-live="polite">
    {imgLoadingMore&&<p className="text-center text-xs font-bold text-zinc-400 py-2 animate-pulse">
     Loading more products…</p>}
   </div>
  </>:<section className="mt-4 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 items-stretch">
   {uniq(shownProducts).map((p,i)=><Card key={p.id} p={p} i={i}/>)}
  </section>}
  {!imgResults&&products.length>0&&<div ref={sentinelRef} className="mt-4" aria-live="polite">
   {loadingMore&&<div aria-label="Loading more products">
    <p className="text-center text-xs font-bold text-zinc-400 py-2 animate-pulse">Loading more products…</p>
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
    {Array.from({length:2}).map((_,i)=><div key={i} className="bg-white rounded-2xl border border-violet-50 overflow-hidden animate-pulse">
     <div className="aspect-[4/3] bg-zinc-100"/><div className="p-3 space-y-2">
     <div className="h-3 w-full bg-zinc-100 rounded"/><div className="h-3 w-2/3 bg-zinc-100 rounded"/></div></div>)}
    </div></div>}
   {loadMoreErr&&<p className="text-center text-xs font-bold text-amber-700 py-3">
    Slow connection — more products will load automatically…</p>}
   {exhausted&&!loading&&!loadingMore&&<p className="text-center text-sm font-semibold text-zinc-500 py-6">
    You have seen everything here. Try a search for more.</p>}
  </div>}
  {(loading||loadErr)&&products.length===0&&<div className="mt-4 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5" aria-label="Loading products">
   {Array.from({length:4}).map((_,i)=><div key={i} className="bg-white rounded-2xl border border-violet-50 overflow-hidden animate-pulse">
    <div className="aspect-square bg-zinc-100"/>
    <div className="p-3 space-y-2"><div className="h-3 w-full bg-zinc-100 rounded"/>
    <div className="h-3 w-2/3 bg-zinc-100 rounded"/><div className="h-8 w-full bg-zinc-100 rounded-full"/></div></div>)}
  </div>}
  {loadErr&&!imgResults&&<p className="mt-3 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1.5">
   <RefreshCw size={12} className="animate-spin"/>Slow connection — fresh products loading automatically…</p>}
  {!loading&&!loadErr&&settledKey===paramsKey&&products.length===0&&!imgResults&&<div className="py-16 text-center px-2">
   <PackageSearch className="mx-auto text-zinc-300" size={48}/>
   <p className="mt-3 font-black text-lg">No products found</p>
   <p className="text-sm text-zinc-500 mt-1 max-w-md mx-auto">{chips.length
     ?`Your filters together are too strict (${chips.map((c:any)=>c.label).join(" · ")}). Remove the strictest one to see results.`
     :q.trim()?`Nothing matched “${q.trim()}” right now. Try a shorter or different search.`
     :"Try a different search or clear your filters."}</p>
   <div className="mt-4 flex gap-2 justify-center flex-wrap">
   {(()=>{ const relax=brand?{label:`Remove brand filter (${brand})`,fn:()=>setBrand("")}
     :minDiscount?{label:`Remove ${minDiscount}%+ off filter`,fn:()=>setMinDiscount(0)}
     :minRating?{label:`Remove ${minRating}★ & up filter`,fn:()=>setMinRating(0)}
     :(minP||max)?{label:"Remove price filter",fn:()=>{setMinP(0);setMax(0);}}
     :cat?{label:`Remove category filter (${cat})`,fn:()=>{setCat("");setCatId("");}}:null;
    return relax?<Button onClick={relax.fn}>{relax.label}</Button>:null; })()}
   <Button variant="outline" onClick={()=>{setQ("");clearAllFilters();setSort("featured");setFeed("foryou");}}>Clear search & filters</Button>
   </div>
   <p className="mt-6 text-xs font-black text-zinc-500">Try trending searches</p>
   <div className="mt-2 flex flex-wrap justify-center gap-1.5">
    {["hoodie","earbuds","watch","shoes","bag","phone"].map(t=>
     <button key={t} onClick={()=>{setQ(t);saveRecent(t);clearAllFilters();}}
      className="rounded-full border border-violet-100 bg-white px-3 py-1.5 text-xs font-semibold">{t}</button>)}
   </div></div>}

  {!loading&&!loadingMore&&exhausted&&products.length>0&&<section className="mt-10 rounded-3xl bg-zinc-900 text-white p-6 sm:p-8">
   <h2 className="text-xl font-black flex items-center gap-2"><Gift size={20}/>Get offers first</h2>
   <p className="text-sm text-white/70 mt-1">Join the Museshop newsletter for deals and new arrivals.</p>
   <form className="mt-4 flex gap-2 max-w-md" onSubmit={async e=>{e.preventDefault();
    const r=await fetch("/api/newsletter",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email})});
    setMsg(r.ok?"Subscribed. Welcome to Museshop!":"Enter a valid email.");}}>
    <input value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@email.com"
     className="flex-1 h-11 rounded-full px-4 text-zinc-900 outline-none text-sm min-w-0"/>
    <Button type="submit">Join</Button></form>{msg&&<p className="mt-2 text-sm">{msg}</p>}</section>}

  {/* Filter drawer */}
  {open&&<div className="fixed inset-0 z-50 bg-black/40" onClick={()=>setOpen(false)}>
   <aside onClick={e=>e.stopPropagation()}
    className="absolute right-0 top-0 h-full w-[86%] max-w-sm bg-white p-5 overflow-y-auto rounded-l-3xl">
    <div className="flex items-center justify-between"><h2 className="text-lg font-black">Filters</h2>
     <button onClick={()=>setOpen(false)} aria-label="Close"><X/></button></div>
    <h3 className="mt-5 font-bold text-sm">Category</h3>
    <div className="mt-2 flex flex-wrap gap-2">{["",...cats].map(c=>
     <button key={c||"all"} onClick={()=>{setCat(c);setCatId("");}}
      className={`rounded-full px-3 h-8 text-xs font-semibold border ${cat===c&&!catId?"grad text-white border-transparent":"border-violet-100"}`}>{c||"All"}</button>)}</div>
    <input value={catQ} onChange={async e=>{const v=e.target.value; setCatQ(v);
      const d=await (await fetch(`/api/categories?q=${encodeURIComponent(v)}&limit=50`)).json().catch(()=>({}));
      setCatList(d.categories||[]);}}
     placeholder="Search all categories…" className="mt-3 w-full h-10 rounded-xl border px-3 text-sm"/>
    {catList.length>0&&<div className="mt-2 max-h-56 overflow-y-auto grid gap-1">{catList.map((c:any)=>
     <button key={c.id} onClick={()=>{setCat(c.name);setCatId(c.id);setOpen(false);}}
      className="text-left text-sm rounded-lg px-3 py-2 hover:bg-violet-50 border border-violet-50">{c.name}</button>)}</div>}
    <h3 className="mt-6 font-bold text-sm">Price range</h3>
    <div className="mt-2 flex items-center gap-2">
     <input type="number" min={0} value={minP||""} placeholder="Min $"
      onChange={e=>setMinP(Math.max(0,+e.target.value||0))} className="w-full h-10 rounded-xl border px-3 text-sm"/>
     <span className="text-zinc-400">–</span>
     <input type="number" min={0} value={max||""} placeholder="Max $"
      onChange={e=>setMax(Math.max(0,+e.target.value||0))} className="w-full h-10 rounded-xl border px-3 text-sm"/></div>
    <input type="range" min={0} max={2000} step={10} value={max}
     onChange={e=>setMax(+e.target.value)} className="w-full accent-violet-600 mt-2"/>
    <h3 className="mt-6 font-bold text-sm">Minimum rating</h3>
    <div className="mt-2 flex gap-2">{[0,4,4.5].map(r=>
     <button key={r} onClick={()=>setMinRating(r)}
      className={`rounded-full px-3 h-8 text-xs font-semibold border ${minRating===r?"grad text-white border-transparent":"border-violet-100"}`}>{r?`${r}★ & up`:"Any"}</button>)}</div>
    <h3 className="mt-6 font-bold text-sm">Discount</h3>
    <div className="mt-2 flex gap-2 flex-wrap">{[0,10,30,50].map(d=>
     <button key={d} onClick={()=>setMinDiscount(d)}
      className={`rounded-full px-3 h-8 text-xs font-semibold border ${minDiscount===d?"grad text-white border-transparent":"border-violet-100"}`}>{d?`${d}%+ off`:"Any"}</button>)}</div>
    {brands.length>0&&<><h3 className="mt-6 font-bold text-sm">Brand</h3>
    <div className="mt-2 flex gap-2 flex-wrap">
     <button onClick={()=>setBrand("")}
      className={`rounded-full px-3 h-8 text-xs font-semibold border ${!brand?"grad text-white border-transparent":"border-violet-100"}`}>All brands</button>
     {brands.map((b:string)=><button key={b} onClick={()=>setBrand(b)}
      className={`rounded-full px-3 h-8 text-xs font-semibold border ${brand===b?"grad text-white border-transparent":"border-violet-100"}`}>{b}</button>)}
    </div></>}
    <h3 className="mt-6 font-bold text-sm">Delivery</h3>
    <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-600">
     <Truck size={16}/>Delivery fee to {countryName} added at checkout</p>
    <h3 className="mt-6 font-bold text-sm">Sort</h3>
    <select value={sort} onChange={e=>setSort(e.target.value)} className="mt-2 w-full h-11 rounded-xl border px-3">
     <option value="featured">Best Match</option><option value="trending">Top Sales</option><option value="new">New Arrival</option>
     <option value="discount">Biggest Discount</option>
     <option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option>
     <option value="rating">Top rated</option></select>
    <Button className="mt-6 w-full" size="lg" onClick={()=>setOpen(false)}>Show products</Button>
   </aside></div>}
 </div>;
}
export default function Home(){ return <Suspense><HomeInner/></Suspense>; }
