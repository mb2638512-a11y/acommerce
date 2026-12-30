"use client"; import { use, useEffect, useState } from "react"; import Link from "next/link"; import { Star, ShieldCheck, Truck, RotateCcw, PackageSearch, X, ZoomIn, Heart, Share2, Store, MessageCircleQuestion, BellRing, Check, Play, Link2, MessageCircle } from "lucide-react";
import { readInterests, sortByScore } from "@/lib/personal";
import { Button } from "@/components/ui/button"; import { useStore } from "@/components/store"; import { thumb } from "@/lib/utils";
export default function Product({params}:{params:Promise<{id:string}>}){ const {id}=use(params); const [p,setP]=useState<any>(null); const [related,setRelated]=useState<any[]>([]); const [reviews,setReviews]=useState<any[]>([]); const [qty,setQty]=useState(1); const [img,setImg]=useState(""); const [ship,setShip]=useState<any>(null); const [shipLoading,setShipLoading]=useState(true);  const [form,setForm]=useState({name:"",stars:5,text:"",orderId:""}); const [reviewSummary,setReviewSummary]=useState<any>(null); const [reviewMsg,setReviewMsg]=useState(""); const [helped,setHelped]=useState<string[]>([]); const [qSearch,setQSearch]=useState(""); const [variant,setVariant]=useState<any>(null); const [more,setMore]=useState<any[]>([]); const [sheet,setSheet]=useState<null|"cart"|"buy">(null); const [questions,setQuestions]=useState<any[]>([]); const [qForm,setQForm]=useState({name:"",question:""}); const [qMsg,setQMsg]=useState(""); const [shared,setShared]=useState(false); const [shareMenu,setShareMenu]=useState(false); const [showVideo,setShowVideo]=useState(false); const [zoom,setZoom]=useState(false); const [titleMore,setTitleMore]=useState(false); const [descMore,setDescMore]=useState(false); const [detailMore,setDetailMore]=useState(false); const [activeTab,setActiveTab]=useState("overview"); const [bundle,setBundle]=useState<string[]>([]); const [notFound,setNotFound]=useState(false); const {add,wish,wishItems=[],toggleWish,toast,dataSaver,country="PK",countryName="Pakistan",currency="PKR",fxStale=false,fmt=(c:number)=>"$"+(c/100).toFixed(2),fmtUsd=(c:number)=>"$"+(c/100).toFixed(2)}=useStore();
 useEffect(()=>{ const pid=id.replace(/[^0-9]/g,""); if(!pid){setShipLoading(false);return;} setShip(null); setShipLoading(true); let live=true; fetch(`/api/delivery?id=${pid}&qty=${qty}&country=${country}`).then(r=>r.json()).then(d=>{if(live){setShip(d.estimate||d.deliveryChargeCents!=null?{...(d.estimate||{}),freeDelivery:d.freeDelivery,feeCents:d.deliveryChargeCents}:null);setShipLoading(false);}}).catch(()=>{if(live){setShip(null);setShipLoading(false);}}); return ()=>{live=false;}; },[id,qty,country]);
 useEffect(()=>{ if(!p?.id)return; try{
   const prev=JSON.parse(localStorage.getItem("ms-recent-viewed")||"[]");
   const next=[{id:p.id,name:p.name,priceCents:p.priceCents,compareAtCents:p.compareAtCents,
     imageUrl:p.imageUrl,rating:p.rating,soldCount:p.soldCount,category:p.category,viewedAt:new Date().toISOString()},
     ...prev.filter((x:any)=>x.id!==p.id)].slice(0,12);
   localStorage.setItem("ms-recent-viewed",JSON.stringify(next)); }catch{} },[p?.id]);
 useEffect(()=>{ fetch(`/api/products?id=${encodeURIComponent(id)}`).then(r=>r.json()).then(d=>{ setP(d.product||null); const ints=readInterests(); setRelated(sortByScore(d.related||[],ints)); setMore(sortByScore(d.moreToLove||[],ints)); if(!d.product)setNotFound(true); }).catch(()=>setNotFound(true)); fetch(`/api/reviews?productId=${id}`).then(r=>r.json()).then(d=>{setReviews(d.reviews||[]);setReviewSummary(d.summary||null);}).catch(()=>{}); try{setHelped(JSON.parse(localStorage.getItem("ms-review-helped")||"[]"));}catch{}
 fetch(`/api/questions?productId=${encodeURIComponent(id)}`).then(r=>r.json()).then(d=>setQuestions(d.questions||[])).catch(()=>{}); },[id]);
 useEffect(()=>{ if(!p?.id)return;
   const ids=["overview","ratings","details","recommend"];
   const obs=new IntersectionObserver(es=>{ es.forEach(e=>{ if(e.isIntersecting) setActiveTab(e.target.id); }); },
     {rootMargin:"-130px 0px -55% 0px"});
   ids.forEach(i=>{ const el=document.getElementById(i); if(el)obs.observe(el); });
   return ()=>obs.disconnect(); },[p?.id]);
 if(!p) return notFound
  ?<div className="py-20 text-center"><p className="font-black text-lg">Product not found</p>
    <p className="text-sm text-zinc-500 mt-1">It may have sold out or moved.</p>
    <Link href="/"><Button className="mt-4">Continue shopping</Button></Link></div>
  :<div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6 bg-white rounded-3xl border p-4 sm:p-6 animate-pulse" aria-label="Loading product">
    <div className="aspect-square bg-zinc-100 rounded-2xl"/><div className="space-y-3"><div className="h-4 w-1/4 bg-zinc-100 rounded"/><div className="h-8 w-full bg-zinc-100 rounded"/><div className="h-4 w-1/2 bg-zinc-100 rounded"/><div className="h-10 w-1/3 bg-zinc-100 rounded"/><div className="h-11 w-full bg-zinc-100 rounded-full"/></div></div>;
 const priceCents=variant?.priceCents||p.priceCents;
 // Size/color guide sirf asal data se: specs + variant labels.
 const guideSpecs=(p.specs||[]).filter((sp:any)=>
  /size|dimension|length|width|height|weight|color|colour|material|fit/i.test(sp.name));
 const variantWords=[...new Set<string>((p.variants||[]).flatMap((v:any)=>
  String(v.label||"").split(/[·,/|]/).map((x:string)=>x.trim()).filter(Boolean)))];
 const sizeWords=variantWords.filter(w=>/^(xs|s|m|l|xl|xxl|xxxl|\d+(\.\d+)?(cm|mm|inch|in)?)$/i.test(w));
 const colorWords=variantWords.filter(w=>/black|white|red|blue|green|pink|grey|gray|brown|beige|purple|yellow|orange|gold|silver|navy|khaki/i.test(w));
 const etaText=(()=>{ if(!ship||ship.minDays==null&&ship.maxDays==null) return "";
  const fmtD=(d:number)=>new Date(Date.now()+d*864e5)
   .toLocaleDateString(undefined,{day:"numeric",month:"short"});
  const lo=ship.minDays??ship.maxDays, hi=ship.maxDays??ship.minDays;
  return lo===hi?`Arrives around ${fmtD(lo)}`:`Arrives ${fmtD(lo)} – ${fmtD(hi)}`; })();
 const cartItem={...p,priceCents,...(variant?{skuId:variant.skuId,variantLabel:variant.label}:{skuId:undefined})};
 const savedPrice=wishItems.find((w:any)=>w.id===p.id)?.priceCents;
 const priceDropped=savedPrice&&p.priceCents<savedPrice;
 const shareText=()=>`${p.name} — ${fmt(priceCents)} on Museshop`;
 const copyLink=async()=>{ try{ await navigator.clipboard.writeText(window.location.href);
   setShared(true); setTimeout(()=>setShared(false),2000);
   toast?.("Link copied"); setShareMenu(false); }catch{} };
 const shareWhatsApp=()=>{ window.open(
   `https://wa.me/?text=${encodeURIComponent(shareText()+" "+window.location.href)}`,
   "_blank","noopener"); setShareMenu(false); };
 const share=async()=>{ const url=window.location.href;
   try{ if(navigator.share){ await navigator.share({title:p.name,text:shareText(),url}); }
     else setShareMenu(m=>!m); }catch{} };
 const openSheet=(mode:"cart"|"buy")=>{
   if((p.variants||[]).length>1&&window.innerWidth<768) setSheet(mode);
   else if(mode==="cart") add(cartItem,qty,true);
   else { add(cartItem,qty); window.location.href="/checkout"; } };
 const confirmSheet=()=>{ const mode=sheet; setSheet(null);
   if(mode==="cart") add(cartItem,qty,true);
   else if(mode==="buy"){ add(cartItem,qty); window.location.href="/checkout"; } };
 const scrollTo=(anchor:string)=>{ const el=document.getElementById(anchor); if(!el)return;
   setActiveTab(anchor);
   window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-128,behavior:"smooth"}); };
 return <div className="mt-4 pb-28 md:pb-0">
 <nav aria-label="Product sections" className="sticky top-[3.65rem] z-30 bg-white rounded-full border border-violet-100 p-1 flex gap-1 overflow-x-auto no-scrollbar shadow-md">
  {[["overview","Overview"],["ratings","Ratings"],["details","Product Details"],["recommend","Recommend"]].map(([a,label])=>
   <button key={a} onClick={()=>scrollTo(a)} aria-current={activeTab===a?"true":undefined}
    className={`flex-1 shrink-0 rounded-full px-3 h-10 text-[13px] sm:text-sm font-black whitespace-nowrap ${activeTab===a?"grad text-white":"text-zinc-800 hover:bg-violet-50"}`}>{label}</button>)}
 </nav>
 <div id="overview" className="scroll-mt-32 mt-3 grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6 bg-white rounded-3xl border p-4 sm:p-6">
  <div className="min-w-0">
  {showVideo&&p.videoUrl
   ?<video src={p.videoUrl} controls autoPlay playsInline preload="metadata"
     poster={thumb(p.imageUrl,800)}
     className="w-full aspect-square rounded-2xl bg-black object-contain"/>
   :<button onClick={()=>setZoom(true)} className="relative block w-full" aria-label="Zoom image">
  <img src={dataSaver?thumb(img||p.imageUrl,480,65):thumb(img||p.imageUrl,800)} alt={p.name} width={800} height={800} fetchPriority="high" decoding="async" className="w-full aspect-square object-cover rounded-2xl bg-zinc-50"/>
  <span className="absolute bottom-3 right-3 bg-black/55 text-white rounded-full p-2"><ZoomIn size={16}/></span></button>}
  {zoom&&<div className="fixed inset-0 z-50 bg-black/85 grid place-items-center p-4" onClick={()=>setZoom(false)}>
   <img src={img||p.imageUrl} alt={p.name} className="max-h-[88vh] max-w-full rounded-2xl object-contain"/>
   <button className="absolute top-4 right-4 text-white bg-white/15 rounded-full p-2" aria-label="Close zoom"><X/></button></div>}
  {((p.images||[]).length>1||p.videoUrl)&&<div className="mt-2 flex gap-2 overflow-x-auto">
   {p.videoUrl&&<button onClick={()=>setShowVideo(true)} aria-label="Play product video"
     className={`relative shrink-0 rounded-xl border-2 ${showVideo?"border-violet-500":"border-transparent"}`}>
     <img src={thumb(p.imageUrl,160)} alt="" loading="lazy" decoding="async" className="w-16 h-16 object-cover rounded-xl"/>
     <span className="absolute inset-0 grid place-items-center"><span className="bg-black/60 text-white rounded-full p-2"><Play size={14} fill="currentColor"/></span></span>
     <span className="absolute bottom-1 left-1 bg-black/60 text-white text-[9px] font-black rounded px-1">VIDEO</span>
    </button>}
   {(p.images||[]).slice(0,8).map((src:string,i:number)=><button key={i} onClick={()=>{setImg(src);setShowVideo(false);}} className={`shrink-0 rounded-xl border-2 ${!showVideo&&(img||p.imageUrl)===src?"border-violet-500":"border-transparent"}`}><img src={thumb(src,160)} alt="" loading="lazy" decoding="async" className="w-16 h-16 object-cover rounded-xl"/></button>)}
  </div>}
  {p.videoUrl&&dataSaver&&!showVideo&&<p className="mt-1.5 text-[11px] text-zinc-400">Product video available — tap VIDEO to load it (saves data until you tap).</p>}</div>
  <div className="min-w-0"><p className="text-xs uppercase font-bold text-violet-600">{p.category} · SKU {p.sku}</p><h1 className={`mt-1 text-xl sm:text-3xl font-black break-words ${titleMore?"":"line-clamp-2"}`}>{p.name}</h1>
  {p.name.length>80&&<button onClick={()=>setTitleMore(!titleMore)} className="mt-1 text-sm font-black text-violet-700 underline">{titleMore?"See less":"See more"}</button>}
  <p className="mt-2 flex items-center gap-1 text-amber-500 font-bold"><Star size={16} fill="currentColor"/>{p.rating}<span className="text-zinc-400 font-normal text-sm">· {p.stock} in stock{p.soldCount?` · ${p.soldCount} sold`:""}</span></p>
  <p className={`mt-3 text-zinc-600 leading-relaxed break-words ${descMore?"":"line-clamp-4"}`}>{p.description}</p>
  {(p.description||"").length>220&&<button onClick={()=>setDescMore(!descMore)} className="mt-1 text-sm font-black text-violet-700 underline">{descMore?"See less":"See more"}</button>}
  <div className="mt-4 flex items-baseline gap-3 flex-wrap"><span className="text-3xl font-black text-rose-600">{fmt(priceCents)}</span>{p.compareAtCents>priceCents&&<><s className="text-zinc-400">{fmt(p.compareAtCents)}</s><span className="bg-rose-50 text-rose-600 text-xs font-black rounded-full px-2 py-0.5">-{Math.round((1-priceCents/p.compareAtCents)*100)}%</span></>}
  <span className="ml-auto flex gap-2">
   <span className="relative">
   <button aria-label="Share product" aria-expanded={shareMenu} onClick={share} className="h-10 w-10 grid place-items-center rounded-full border border-violet-100">
    {shared?<Check size={18} className="text-emerald-600"/>:<Share2 size={18} className="text-zinc-500"/>}</button>
   {shareMenu&&<span className="absolute right-0 top-11 z-40 w-48 bg-white rounded-2xl border border-violet-100 shadow-xl p-1.5 grid">
    <button onClick={shareWhatsApp} className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold hover:bg-violet-50 text-left">
     <MessageCircle size={16} className="text-emerald-600"/>Share on WhatsApp</button>
    <button onClick={copyLink} className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold hover:bg-violet-50 text-left">
     <Link2 size={16} className="text-violet-600"/>Copy link</button>
   </span>}</span>
   <button aria-label="Wishlist and price alert" title="Save & price alert" onClick={()=>toggleWish(p.id,p)} className="h-10 w-10 grid place-items-center rounded-full border border-violet-100"><Heart size={18} className={wish?.includes(p.id)?"text-pink-600":"text-zinc-400"} fill={wish?.includes(p.id)?"currentColor":"none"}/></button>
  </span></div>
  {priceDropped&&<p className="mt-2 inline-flex items-center gap-1.5 text-sm font-black text-emerald-700 bg-emerald-50 rounded-full px-3 py-1">
   <BellRing size={15}/>Price dropped since you saved it</p>}
  {wish?.includes(p.id)&&!priceDropped&&<p className="mt-2 text-xs font-semibold text-zinc-500">
   Price alert on — we will badge this product if the price drops.</p>}
  {(p.variants||[]).length>1&&<div className="mt-5"><p className="font-bold text-sm mb-2">Choose an option{variant?`: ${variant.label}`:""}</p>
   <div className="flex flex-wrap gap-2">{p.variants.map((v:any,i:number)=>
    <button key={v.skuId||i} disabled={v.stock===0} onClick={()=>setVariant(v)}
     className={`rounded-full px-3.5 min-h-11 py-1.5 text-xs font-semibold border disabled:opacity-40 ${variant?.skuId===v.skuId?"grad text-white border-transparent":"border-violet-100 bg-white"}`}>
     {v.imageUrl&&<img src={thumb(v.imageUrl,160)} alt="" loading="lazy" decoding="async" className="w-6 h-6 rounded-md object-cover inline-block mr-1.5 -my-1"/>}
     {v.label} · {fmt(v.priceCents)}{v.stock===0?" · Sold out":""}</button>)}</div></div>}
  <div className="mt-5 flex flex-wrap items-center gap-2.5"><div className="flex items-center border rounded-full"><button aria-label="Decrease quantity" className="w-10 h-11" onClick={()=>setQty(Math.max(1,qty-1))}>−</button><span className="w-8 text-center font-bold">{qty}</span><button aria-label="Increase quantity" className="w-10 h-11" onClick={()=>setQty(qty+1)}>+</button></div>
  <Button size="lg" className="flex-1 sm:flex-none" onClick={()=>openSheet("cart")}>Add to cart</Button><Button size="lg" variant="outline" className="flex-1 sm:flex-none" onClick={()=>openSheet("buy")}>Buy now</Button></div>
  {(guideSpecs.length>0||sizeWords.length>1||colorWords.length>1)&&
  <div className="mt-5 border rounded-2xl p-4 text-sm space-y-2">
   <p className="font-bold">Size & color guide</p>
   {sizeWords.length>1&&<p className="text-zinc-600">Sizes available: <b className="text-zinc-800">{sizeWords.join(" · ")}</b></p>}
   {colorWords.length>1&&<p className="text-zinc-600">Colors available: <b className="text-zinc-800">{colorWords.join(" · ")}</b></p>}
   {guideSpecs.map((sp:any)=><p key={sp.name} className="text-zinc-600 flex justify-between gap-3">
    <span>{sp.name}</span><b className="text-zinc-800 text-right">{sp.value}</b></p>)}
   <p className="text-xs text-zinc-500">Between sizes? Check the measurements above, or ask a question below before ordering.</p>
  </div>}
  <div className="mt-5 border rounded-2xl p-4 text-sm space-y-2">
  <p className="font-bold">Delivery</p>
  <p className="text-zinc-600">Deliver to <b className="text-zinc-800">{countryName}</b></p>
  <p className="text-zinc-600">{shipLoading?"Checking delivery time…":ship&&(ship.minDays!=null||ship.maxDays!=null)?`Estimated delivery to ${countryName}: ${ship.minDays??ship.maxDays}–${ship.maxDays??ship.minDays} days${etaText?` · ${etaText}`:""}`:`Delivery time to ${countryName} confirmed after order`} {(p.freeDelivery||ship?.freeDelivery||ship?.feeCents===0)?<> · <b className="text-emerald-600">Free delivery</b></>:ship?.feeCents!=null?<> · <b>Delivery fee {fmt(ship.feeCents)}</b></>:<> · <b>Delivery fee added at checkout</b></>}</p>
  <p className="text-zinc-500">Delivery fee is added to your order at checkout. Customs duty, if your country charges it, is paid by you.</p>
  {currency!=="USD"&&<p className="text-zinc-500">Prices shown in {currency}{fxStale?" (exchange rate may be a few days old)":""} · you pay in USD at checkout.</p>}
  <p className="text-zinc-500">Secure prepaid payment. Track your order anytime with your Order ID.</p>
  <p className="text-zinc-500">Returns: if your parcel does not arrive, or arrives wrong or damaged,
   you get a reship or a full refund. <Link href="/refund-policy" className="underline font-semibold">Read the refund policy</Link></p>
  <div className="grid grid-cols-2 gap-2 pt-1 text-xs font-semibold">
   <span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} className="text-violet-600"/>Secure payment</span>
   <span className="inline-flex items-center gap-1.5"><Truck size={15} className="text-violet-600"/>{p.freeDelivery?`Free delivery to ${countryName}`:"Delivery fee added at checkout"}</span>
   <span className="inline-flex items-center gap-1.5"><PackageSearch size={15} className="text-violet-600"/>Order tracking</span>
   <Link href="/refund-policy" className="inline-flex items-center gap-1.5 underline"><RotateCcw size={15} className="text-violet-600"/>Refund policy</Link>
  </div>
 </div></div></div>
 <div className="fixed bottom-16 inset-x-0 z-40 md:hidden glass border-t border-violet-100 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex items-center gap-2.5 shadow-[0_-10px_30px_rgba(76,29,149,.10)]">
  <div className="min-w-0"><p className="font-black">{fmt(priceCents)}</p>
  <p className={`text-[11px] font-bold ${p.freeDelivery?"text-emerald-600":"text-zinc-400"}`}>{p.freeDelivery?`Free delivery to ${countryName}`:"Delivery fee added at checkout"}</p></div>
  <Button className="flex-1 h-12" onClick={()=>openSheet("cart")}>Add to cart</Button>
  <Button variant="outline" className="h-12" onClick={()=>openSheet("buy")}>Buy now</Button>
 </div>
  {/* Ratings summary — asal rating/sold, fake review text kabhi nahi */}
  <section id="ratings" className="scroll-mt-32 mt-6 bg-white rounded-3xl border p-5">
   <h2 className="font-black text-lg">Ratings & reviews</h2>
   <div className="mt-3 flex items-center gap-5 flex-wrap">
    <div className="text-center"><p className="text-4xl font-black">{p.rating}</p>
     <p className="text-amber-500 text-lg leading-none">{"★".repeat(Math.round(p.rating))}<span className="text-zinc-300">{"★".repeat(5-Math.round(p.rating))}</span></p>
     <p className="text-xs text-zinc-500 mt-1">Product rating</p></div>
    <div className="text-sm space-y-1">
     {p.soldCount?<p><b>{Number(p.soldCount).toLocaleString()}</b> sold</p>:null}
     <p><b>{reviews.length}</b> review{reviews.length===1?"":"s"} on Museshop</p>
     <p className="text-zinc-500">{p.freeDelivery?"Free delivery":"Delivery fee added at checkout"} · Secure prepaid payment</p>
    </div>
   </div>
   {reviewSummary?.count>0&&<div className="mt-4 border-t pt-4 grid sm:grid-cols-[auto_1fr] gap-5 items-center">
    <div className="text-center"><p className="text-3xl font-black">{reviewSummary.average}</p>
     <p className="text-xs text-zinc-500">Museshop reviews average</p>
     {reviewSummary.verifiedCount>0&&<p className="text-xs font-bold text-emerald-700 mt-1">{reviewSummary.verifiedCount} verified purchase{reviewSummary.verifiedCount>1?"s":""}</p>}</div>
    <div className="grid gap-1">{reviewSummary.distribution.map((d:any)=>
     <div key={d.stars} className="flex items-center gap-2 text-xs font-bold">
      <span className="w-7">{d.stars} ★</span>
      <span className="flex-1 h-2 rounded-full bg-zinc-100 overflow-hidden">
       <span className="block h-full grad" style={{width:`${reviewSummary.count?Math.round(d.count/reviewSummary.count*100):0}%`}}/></span>
      <span className="w-8 text-right text-zinc-500">{d.count}</span></div>)}</div>
   </div>}
   {reviews.length===0
    ?<p className="text-sm text-zinc-500 mt-4 border-t pt-3">No written reviews on Museshop yet. The rating above is the product's real rating.</p>
    :reviews.map((r:any)=><div key={r.id} className="border-t py-3 mt-2">
      <p className="font-bold text-sm">{r.name} <span className="text-amber-500">{"★".repeat(r.stars)}</span>
       {r.verified&&<span className="ml-2 text-[11px] font-black text-emerald-700 bg-emerald-50 rounded-full px-2 py-0.5">Verified purchase</span>}
       {r.createdAt&&<span className="ml-2 text-xs font-normal text-zinc-400">{new Date(r.createdAt).toLocaleDateString()}</span>}</p>
      <p className="text-sm text-zinc-600 mt-1">{r.text}</p>
      <button disabled={helped.includes(r.id)} onClick={async()=>{
        const res=await fetch("/api/reviews",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:r.id})});
        if(res.ok){ const next=[...helped,r.id]; setHelped(next);
          try{localStorage.setItem("ms-review-helped",JSON.stringify(next));}catch{}
          setReviews((cur:any[])=>cur.map(x=>x.id===r.id?{...x,helpful:(x.helpful||0)+1}:x)); } }}
       className="mt-2 text-xs font-black text-violet-700 underline disabled:text-zinc-400 disabled:no-underline">
       Helpful{r.helpful?` (${r.helpful})`:""}</button></div>)}
   <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]" onSubmit={async e=>{e.preventDefault(); setReviewMsg("");
     const res=await fetch("/api/reviews",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:id,...form})});
     const d=await res.json().catch(()=>({}));
     if(res.ok&&d.review){ setReviews([d.review,...reviews]);
       setReviewSummary((cur:any)=>{ const all=[d.review,...reviews];
         return {count:all.length,average:Math.round(all.reduce((x:number,r:any)=>x+r.stars,0)/all.length*10)/10,
          distribution:[5,4,3,2,1].map(stars=>({stars,count:all.filter((r:any)=>r.stars===stars).length})),
          verifiedCount:all.filter((r:any)=>r.verified).length}; });
       setForm({name:"",stars:5,text:"",orderId:""});
       setReviewMsg(d.review.verified?"Review posted — verified purchase.":"Review posted. Thank you!"); }
     else setReviewMsg(d.error||"Could not post your review.");}}>
   <input required aria-label="Your name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Your name" className="h-11 w-full min-w-0 rounded-xl border px-3"/>
   <select aria-label="Your rating" value={form.stars} onChange={e=>setForm({...form,stars:+e.target.value})} className="h-11 w-full min-w-0 rounded-xl border px-3">{[5,4,3,2,1].map(s=><option key={s} value={s}>{s} stars</option>)}</select>
   <textarea required aria-label="Your review" value={form.text} maxLength={800} onChange={e=>setForm({...form,text:e.target.value})} placeholder="Write your review…" className="w-full min-w-0 rounded-xl border px-3 py-2 sm:col-span-2"/>
   <input aria-label="Order ID for verified purchase (optional)" value={form.orderId} onChange={e=>setForm({...form,orderId:e.target.value})} placeholder="Order ID (optional — for Verified purchase badge)" className="h-11 w-full min-w-0 rounded-xl border px-3 sm:col-span-2"/>
   <Button className="sm:col-span-2">Post review</Button>
   {reviewMsg&&<p className="text-sm font-semibold text-violet-700 sm:col-span-2">{reviewMsg}</p>}</form>
  </section>

  {/* Product details / specifications asal properties se */}
  <section id="details" className="scroll-mt-32 mt-6 bg-white rounded-3xl border p-5">
   <h2 className="font-black text-lg">Product details</h2>
   <p className={`mt-2 text-sm text-zinc-600 leading-relaxed whitespace-pre-line break-words ${detailMore?"":"line-clamp-4"}`}>{p.description}</p>
   {(p.description||"").length>220&&<button onClick={()=>setDetailMore(!detailMore)} className="mt-1 text-sm font-black text-violet-700 underline">{detailMore?"See less":"See more"}</button>}
   {(p.specs||[]).length>0
    ?<table className="mt-4 w-full table-fixed text-sm"><tbody>
      {p.specs.map((sp:any)=><tr key={sp.name} className="border-t">
       <td className="py-2 pr-3 font-bold text-zinc-500 w-2/5 break-words">{sp.name}</td>
       <td className="py-2 font-medium break-words">{sp.value}</td></tr>)}
     </tbody></table>
    :<p className="mt-3 text-sm text-zinc-500">Specifications are confirmed in the product description above.</p>}
   <div className="mt-4 grid sm:grid-cols-3 gap-2 text-sm">
    <p className="border rounded-2xl p-3"><b className="block">Delivery</b>
     <span className="text-zinc-500">{shipLoading?"Checking delivery time…":ship&&(ship.minDays!=null||ship.maxDays!=null)?`Estimated ${ship.minDays??ship.maxDays}–${ship.maxDays??ship.minDays} days${etaText?` · ${etaText}`:""}`:"Confirmed after order"} · {(p.freeDelivery||ship?.freeDelivery||ship?.feeCents===0)?"Free delivery":ship?.feeCents!=null?`Delivery fee ${fmt(ship.feeCents)}`:"Delivery fee added at checkout"}</span></p>
    <p className="border rounded-2xl p-3"><b className="block">Returns & refund</b>
     <span className="text-zinc-500">Non-delivery, wrong or damaged item: reship or full refund.</span></p>
    <p className="border rounded-2xl p-3"><b className="block">Payment</b>
     <span className="text-zinc-500">Secure prepaid payment. No cash on delivery.</span></p>
   </div>
  </section>

  {/* Questions about this product */}
  <section className="mt-6 bg-white rounded-3xl border p-5">
   <h2 className="font-black text-lg flex items-center gap-2">
    <MessageCircleQuestion size={20} className="text-violet-600"/>Questions about this product</h2>
   {questions.length>0&&<p className="text-xs font-bold text-zinc-500 mt-1">{questions.length} answered question{questions.length>1?"s":""}</p>}
   {questions.length>2&&<input aria-label="Search answered questions" value={qSearch}
     onChange={e=>setQSearch(e.target.value)} placeholder="Search answered questions…"
     className="mt-3 h-11 w-full rounded-xl border px-3"/>}
   {questions.length===0
    ?<p className="text-sm text-zinc-500 mt-2">No answered questions yet. Ask below and we will reply here.</p>
    :(()=>{ const shown=questions.filter((q:any)=>!qSearch.trim()||
        `${q.question} ${q.answer}`.toLowerCase().includes(qSearch.trim().toLowerCase()));
      return shown.length===0
       ?<p className="text-sm text-zinc-500 mt-3">No answered question matches that search. Ask below and we will reply here.</p>
       :shown.map((q:any)=><div key={q.id} className="border-t py-3 mt-2">
      <p className="text-sm"><b>Q:</b> {q.question} <span className="text-zinc-400">— {q.name}{q.createdAt?` · ${new Date(q.createdAt).toLocaleDateString()}`:""}</span></p>
      <p className="text-sm text-zinc-600 mt-1"><b className="text-violet-700">Museshop:</b> {q.answer}</p>
     </div>); })()}
   <form className="mt-4 grid gap-2" onSubmit={async e=>{e.preventDefault(); setQMsg("");
     const r=await fetch("/api/questions",{method:"POST",headers:{"Content-Type":"application/json"},
       body:JSON.stringify({productId:id,...qForm})});
     const d=await r.json().catch(()=>({}));
     if(r.ok){ setQMsg(d.message||"Question sent."); setQForm({name:"",question:""}); }
     else setQMsg(d.error||"Could not send your question.");}}>
    <input aria-label="Your name (optional)" value={qForm.name} onChange={e=>setQForm({...qForm,name:e.target.value})}
     placeholder="Your name (optional)" className="h-11 w-full min-w-0 rounded-xl border px-3"/>
    <textarea required aria-label="Your question" value={qForm.question} maxLength={500}
     onChange={e=>setQForm({...qForm,question:e.target.value})}
     placeholder="Ask about size, quality, delivery…" className="w-full min-w-0 rounded-xl border px-3 py-2"/>
    <Button>Ask question</Button>
    {qMsg&&<p className="text-sm font-semibold text-violet-700">{qMsg}</p>}
   </form>
  </section>

  {/* Store card + More from Store */}
  <section className="mt-6 bg-white rounded-3xl border p-5">
   <div className="flex items-center gap-3 flex-wrap">
    <span className="w-12 h-12 rounded-2xl grad text-white grid place-items-center"><Store size={22}/></span>
    <div className="flex-1 min-w-0">
     <p className="font-black">Museshop</p>
     <p className="text-xs text-zinc-500">Quality products, honest prices · Worldwide delivery, fee shown at checkout · Order tracking on every parcel</p>
    </div>
    <Link href="/"><Button variant="outline">Visit store</Button></Link>
   </div>
   {more.length>0&&<><h3 className="mt-5 font-black">More from Store</h3>
   <div className="mt-3 flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
    {more.map((r:any)=><Link key={r.id} href={`/product/${r.id}`} className="shrink-0 w-32">
     <img src={thumb(r.imageUrl,350)} alt={r.name} loading="lazy" decoding="async" className="w-full aspect-square object-cover rounded-2xl bg-zinc-50"/>
     <span className="block mt-1 text-[11px] font-medium line-clamp-2">{r.name}</span>
     <span className="block text-xs font-black text-rose-600">{fmt(r.priceCents)}</span></Link>)}
   </div></>}
  </section>

  {/* Buy together — asal related products, kul qeemat saaf */}
  {related.length>=2&&<section className="mt-6 bg-white rounded-3xl border border-violet-100 p-4">
   <h2 className="font-black text-lg">Frequently bought together</h2>
   <div className="mt-3 grid gap-2">
    {[p,...related.slice(0,2)].map((r:any,i:number)=>{
     const checked=i===0||bundle.includes(r.id);
     return <label key={r.id} className="flex items-center gap-3 rounded-2xl border border-violet-50 p-2.5 cursor-pointer">
      <input type="checkbox" checked={checked} disabled={i===0}
       onChange={()=>setBundle(b=>b.includes(r.id)?b.filter(x=>x!==r.id):[...b,r.id])}
       className="accent-violet-600 w-4 h-4 shrink-0"/>
      <img src={thumb(r.imageUrl,160)} alt="" loading="lazy" decoding="async" className="w-14 h-14 rounded-xl object-cover bg-zinc-50"/>
      <span className="flex-1 min-w-0"><span className="block text-sm font-semibold line-clamp-2">{r.name}</span>
       <span className="text-xs text-amber-500 font-bold">★ {r.rating}</span></span>
      <b className="text-sm shrink-0">{fmt(i===0?priceCents:r.priceCents)}</b></label>; })}
   </div>
   <div className="mt-3 flex items-center gap-3 flex-wrap">
    <p className="font-black">Total: {fmt(priceCents*qty+related.slice(0,2)
      .filter((r:any)=>bundle.includes(r.id)).reduce((sum:number,r:any)=>sum+r.priceCents,0))}
     {(()=>{ const save=[{compareAtCents:p.compareAtCents,priceCents},
       ...related.slice(0,2).filter((r:any)=>bundle.includes(r.id))]
       .reduce((sum:number,r:any)=>sum+Math.max(0,(r.compareAtCents||0)-r.priceCents),0);
       return save>0?<span className="ml-2 text-sm font-black text-emerald-600">
        You save {fmt(save)} vs list price</span>:null; })()}</p>
    <button onClick={()=>setBundle(related.slice(0,2).map((r:any)=>r.id))}
     className="text-xs font-black text-violet-700 underline">Select all</button>
    <Button onClick={()=>{ add(cartItem,qty,false);
      related.slice(0,2).filter((r:any)=>bundle.includes(r.id)).forEach((r:any)=>add(r,1,false));
      toast("Added to cart"); }}>Add selected to cart</Button>
   </div></section>}

  {/* Recommend */}
  <section id="recommend" className="scroll-mt-32 mt-6">
   <h2 className="font-black text-lg">Recommend for you</h2>
   {related.length>0
    ?<div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">{related.map((r:any)=>
      <Link key={r.id} href={`/product/${r.id}`} className="bg-white rounded-2xl border overflow-hidden">
       <img src={thumb(r.imageUrl,480)} alt={r.name} loading="lazy" decoding="async" className="aspect-square w-full object-cover"/>
       <div className="p-3"><p className="text-sm font-semibold line-clamp-2">{r.name}</p>
       <p className="text-xs text-amber-500 font-bold mt-0.5">★ {r.rating}{r.soldCount?` · ${Number(r.soldCount).toLocaleString()} sold`:""}</p>
       <p className="font-black mt-1">{fmt(r.priceCents)}</p></div></Link>)}</div>
    :<p className="text-sm text-zinc-500 mt-2">More products are on the <Link href="/" className="underline font-semibold">home page</Link>.</p>}
  </section>

  {/* Variant bottom sheet (mobile) */}
  {sheet&&<div className="fixed inset-0 z-[65] bg-black/50" onClick={()=>setSheet(null)}>
   <div onClick={e=>e.stopPropagation()}
    className="absolute bottom-0 inset-x-0 bg-white rounded-t-3xl p-5 max-h-[85vh] overflow-y-auto">
    <div className="flex gap-3">
     <img src={thumb((variant?.imageUrl)||p.imageUrl,350)} alt="" decoding="async" className="w-20 h-20 rounded-2xl object-cover bg-zinc-50"/>
     <div className="flex-1 min-w-0">
      <p className="text-xl font-black text-rose-600">{fmt(priceCents)}</p>
      <p className="text-sm text-zinc-500 line-clamp-2">{p.name}</p>
      <p className={`text-xs font-bold mt-0.5 ${p.freeDelivery?"text-emerald-600":"text-zinc-400"}`}>{p.freeDelivery?`Free delivery to ${countryName}`:"Delivery fee added at checkout"}</p>
     </div>
     <button aria-label="Close" onClick={()=>setSheet(null)}><X/></button>
    </div>
    {(p.variants||[]).length>1&&<div className="mt-4">
     <p className="font-bold text-sm">Choose an option{variant?`: ${variant.label}`:""}</p>
     <div className="mt-2 grid grid-cols-3 gap-2">
      {p.variants.map((v:any,i:number)=>
       <button key={v.skuId||i} disabled={v.stock===0} onClick={()=>setVariant(v)}
        className={`rounded-2xl border p-2 text-left disabled:opacity-40 ${variant?.skuId===v.skuId?"border-violet-500 bg-violet-50":"border-violet-100"}`}>
        {v.imageUrl&&<img src={thumb(v.imageUrl,350)} alt="" loading="lazy" decoding="async" className="w-full aspect-square object-cover rounded-xl"/>}
        <span className="block mt-1 text-[11px] font-semibold line-clamp-2">{v.label}</span>
        <span className="block text-xs font-black">{fmt(v.priceCents)}{v.stock===0?" · Sold out":""}</span>
       </button>)}
     </div></div>}
    <div className="mt-4 flex items-center justify-between">
     <p className="font-bold text-sm">Quantity</p>
     <div className="flex items-center border rounded-full">
      <button aria-label="Decrease quantity" className="w-10 h-11" onClick={()=>setQty(Math.max(1,qty-1))}>−</button>
      <span className="w-8 text-center font-bold">{qty}</span>
      <button aria-label="Increase quantity" className="w-10 h-11" onClick={()=>setQty(qty+1)}>+</button>
     </div>
    </div>
    <Button size="lg" className="mt-5 w-full" onClick={confirmSheet}>
     {sheet==="buy"?"Buy now":"Add to cart"} · {fmt(priceCents*qty)}</Button>
   </div></div>}
 </div>;
}
