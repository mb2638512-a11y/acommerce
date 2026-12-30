"use client"; import { useEffect, useState } from "react"; import Link from "next/link";
import { ArrowUp, Moon, Sun, X, Scale, WifiOff, ShoppingCart, RefreshCw } from "lucide-react";
import { usePathname } from "next/navigation";
import { useStore } from "./store"; import { startCacheSync } from "@/lib/cache-sync"; import { LogoMark } from "./logo"; import { thumb } from "@/lib/utils"; import { Button } from "@/components/ui/button"; import { APP_VERSION } from "@/lib/version";

export function ThemeToggle(){
 const [dark,setDark]=useState(false);
 useEffect(()=>{ const saved=localStorage.getItem("ms-theme");
   const isDark=saved?saved==="dark":window.matchMedia?.("(prefers-color-scheme: dark)").matches;
   setDark(!!isDark); document.documentElement.classList.toggle("dark",!!isDark); },[]);
 const toggle=()=>{ const next=!dark; setDark(next);
   document.documentElement.classList.toggle("dark",next);
   try{localStorage.setItem("ms-theme",next?"dark":"light");}catch{} };
 return <button onClick={toggle} aria-label={dark?"Light mode":"Dark mode"}
  className="p-2 rounded-full hover:bg-violet-50">{dark?<Sun size={20}/>:<Moon size={20}/>}</button>;
}

// Install banner sirf EK: module flag se duplicate mount par bhi ek hi.
let installClaimed=false;
export function Chrome(){
 const [isInstallOwner]=useState(()=>{ if(installClaimed) return false;
  installClaimed=true; return true; });
 const path=usePathname()||"";
 const {compare=[],setCompare,cart=[],count=0,total=0,fmt=(c:number)=>"$"+(c/100).toFixed(2)}=useStore()||{};
 const [showTop,setShowTop]=useState(false);
 const [installEvt,setInstallEvt]=useState<any>(null);
 const [installHidden,setInstallHidden]=useState(true);
 const [offline,setOffline]=useState(false);
 const [openCompare,setOpenCompare]=useState(false);
 const [cartRemind,setCartRemind]=useState(false);
 const [updateReady,setUpdateReady]=useState(false);
 const [waitingWorker,setWaitingWorker]=useState<any>(null);
 const [nativeUpdate,setNativeUpdate]=useState<any>(null);
 // Cart chhoda ho to wapas aane par ek dafa naram yaad-dihani — sirf
 // local, koi notification/spam nahi: cart 30 minute se purana ho,
 // pichli reminder ko 3 din ho gaye hon, aur session mein ek hi dafa.
 useEffect(()=>{ if(!cart.length) return;
   try{ const at=Number(localStorage.getItem("ms-cart-at")||0);
     if(!at){ localStorage.setItem("ms-cart-at",String(Date.now())); return; }
     const reminded=Number(localStorage.getItem("ms-cart-reminded")||0);
     if(Date.now()-at>30*60_000&&Date.now()-reminded>3*86_400_000
        &&!sessionStorage.getItem("ms-cart-remind-shown")){
       sessionStorage.setItem("ms-cart-remind-shown","1");
       const t=setTimeout(()=>setCartRemind(true),2500);
       return ()=>clearTimeout(t); } }catch{} },[cart.length]);
 const dismissCartRemind=()=>{ setCartRemind(false);
   try{localStorage.setItem("ms-cart-reminded",String(Date.now()));}catch{} };
 useEffect(()=>{ startCacheSync();
   const onScroll=()=>setShowTop(window.scrollY>700);
   window.addEventListener("scroll",onScroll,{passive:true});
   const onInstall=(e:any)=>{ e.preventDefault(); setInstallEvt(e);
     // Sahi waqt: pehle user store dekhe (scroll ya 45s), dismiss 7 din yaad.
     try{ const dismissed=Number(localStorage.getItem("ms-install-dismissed")||0);
       if(Date.now()-dismissed<7*86_400_000) return; }catch{}
     const show=()=>setInstallHidden(false);
     if(window.scrollY>600) show();
     else{ const onS=()=>{ if(window.scrollY>600){ show();
       window.removeEventListener("scroll",onS); } };
       window.addEventListener("scroll",onS,{passive:true});
       setTimeout(show,45_000); } };
   window.addEventListener("beforeinstallprompt",onInstall);
   const onOn=()=>setOffline(false), onOff=()=>setOffline(true);
   window.addEventListener("online",onOn); window.addEventListener("offline",onOff);
   setOffline(!navigator.onLine);
   if("serviceWorker" in navigator){
     // Deploy ke baad purana SW/HTML na phanse: update check har load par,
     // naya SW control le to ek dafa reload taake HTML+CSS ek hi version ke hon.
     let reloading=false;
     navigator.serviceWorker.addEventListener("controllerchange",()=>{
       if(reloading) return; reloading=true;
       // Naya version aate hi khud reload — user ko refresh na karna pade.
       // Session feed cache bhi saaf, warna purana rate/design atka rahe.
       // Loop bachao: 15s ke andar dobara reload nahi.
       try{ const last=Number(sessionStorage.getItem("ms-sw-reloaded")||0);
         if(Date.now()-last<15_000) return;
         sessionStorage.setItem("ms-sw-reloaded",String(Date.now()));
         Object.keys(sessionStorage).filter(k=>k.startsWith("ms-feed:")||k==="ms-home")
           .forEach(k=>sessionStorage.removeItem(k)); }catch{}
       window.location.reload(); });
     navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"})
       .then(reg=>{ const check=()=>reg.update().catch(()=>{});
         // Naya version tayyar ho to update patti dikhao, user Update
         // dabaye tabhi activate + reload — beech kaam mein zabardasti nahi.
         const offer=(w:any)=>{ if(w&&navigator.serviceWorker.controller){
           setWaitingWorker(w); setUpdateReady(true); } };
         offer(reg.waiting);
         check();
         // Deploy din mein kabhi bhi ho: har minute + tab wapas aane par
         // update check, naya version mile to patti aa jayegi.
         setInterval(check,60_000);
         document.addEventListener("visibilitychange",()=>{
           if(document.visibilityState==="visible") check(); });
         window.addEventListener("focus",check);
         reg.addEventListener("updatefound",()=>{
           const nw=reg.installing;
           nw?.addEventListener("statechange",()=>{
             if(nw.state==="installed") offer(nw); }); }); })
       .catch(()=>{}); }
   return ()=>{ window.removeEventListener("scroll",onScroll);
     window.removeEventListener("beforeinstallprompt",onInstall);
     window.removeEventListener("online",onOn);
     window.removeEventListener("offline",onOff); };
 },[]);
 // OTA: /api/version har minute + focus/resume par check. Server version
 // is page se naya ho to update patti; Android native purana ho to
 // download patti. Cart/data localStorage mein mehfooz rehta hai.
 useEffect(()=>{ let stop=false;
   const check=async()=>{ try{
     const r=await fetch("/api/version",{cache:"no-store"});
     if(!r.ok) return; const d=await r.json(); if(stop) return;
     const newer=(a:string,b:string)=>{ const x=a.split(".").map(Number),y=b.split(".").map(Number);
       for(let i=0;i<3;i++){ if((x[i]||0)!==(y[i]||0)) return (x[i]||0)>(y[i]||0); } return false; };
     if(d.version&&newer(d.version,APP_VERSION)) setUpdateReady(true);
     const bridge=(window as any).MuseshopApp;
     if(bridge?.versionCode&&d.androidVersionCode>bridge.versionCode())
       setNativeUpdate(d);
   }catch{} };
   check(); const t=setInterval(check,60_000);
   const onVis=()=>{ if(document.visibilityState==="visible") check(); };
   document.addEventListener("visibilitychange",onVis);
   window.addEventListener("focus",check);
   window.addEventListener("museshop-resume",check);
   return ()=>{ stop=true; clearInterval(t);
     document.removeEventListener("visibilitychange",onVis);
     window.removeEventListener("focus",check);
     window.removeEventListener("museshop-resume",check); }; },[]);
 const disc=(p:any)=>p.compareAtCents>p.priceCents
   ?Math.round((1-p.priceCents/p.compareAtCents)*100):0;
 return <>
  {offline&&<div className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] bg-zinc-900 text-white text-xs font-bold rounded-full px-4 py-2 inline-flex items-center gap-2 shadow-2xl">
   <WifiOff size={14}/>You are offline. Saved pages still work.</div>}
  {updateReady&&<div className="fixed top-16 left-1/2 -translate-x-1/2 z-[61] bg-zinc-900 text-white rounded-full pl-4 pr-2 py-2 flex items-center gap-3 shadow-2xl max-w-[92vw]"
   role="status" aria-label="Update available">
   <span className="text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
    <RefreshCw size={15}/>New version available</span>
   <button onClick={()=>{ setUpdateReady(false);
     try{ Object.keys(sessionStorage).filter(k=>k.startsWith("ms-feed:")||k==="ms-home")
       .forEach(k=>sessionStorage.removeItem(k)); }catch{}
     if(waitingWorker){ waitingWorker.postMessage("SKIP_WAITING");
       // controllerchange par reload hota hai; na ho to 3s mein khud restart.
       setTimeout(()=>window.location.reload(),3000); }
     else window.location.reload(); }}
    className="grad rounded-full px-4 h-8 text-sm font-black shrink-0">Update</button>
   <button aria-label="Dismiss update" onClick={()=>setUpdateReady(false)}
    className="p-1 shrink-0"><X size={16}/></button>
  </div>}
  {nativeUpdate&&<div className="fixed top-28 left-1/2 -translate-x-1/2 z-[61] bg-violet-700 text-white rounded-full pl-4 pr-2 py-2 flex items-center gap-3 shadow-2xl max-w-[92vw]"
   role="status" aria-label="App update available">
   <span className="text-xs sm:text-sm font-bold whitespace-nowrap">New app version {nativeUpdate.version}</span>
   <a href={nativeUpdate.apkUrl||"/"} className="bg-white text-violet-700 rounded-full px-4 h-8 text-sm font-black shrink-0 inline-flex items-center">Download</a>
   <button aria-label="Dismiss app update" onClick={()=>setNativeUpdate(null)}
    className="p-1 shrink-0"><X size={16}/></button>
  </div>}
  {isInstallOwner&&installEvt&&!installHidden&&!path.startsWith("/product")&&!path.startsWith("/checkout")&&
   <div className="mx-auto max-w-7xl px-3 sm:px-6 pb-24 md:pb-8">
    <div className="install-card flex items-center gap-3 rounded-3xl border border-violet-100 bg-white p-3.5 shadow-lg shadow-violet-600/5">
     <LogoMark size={42}/>
     <span className="flex-1 min-w-0">
      <span className="block text-sm font-black">Install the Museshop app</span>
      <span className="block text-xs text-zinc-500">Faster opening and easy order tracking.</span></span>
     <button onClick={async()=>{ installEvt.prompt();
       await installEvt.userChoice.catch(()=>{}); setInstallEvt(null); }}
      className="grad text-white text-xs font-black rounded-full px-4 h-9 shrink-0">Install</button>
     <button aria-label="Dismiss install" onClick={()=>{ setInstallHidden(true);
       try{localStorage.setItem("ms-install-dismissed",String(Date.now()));}catch{} }}
      className="p-1.5 text-zinc-400 shrink-0"><X size={16}/></button>
    </div>
   </div>}
  {cartRemind&&cart.length>0&&!path.startsWith("/cart")&&!path.startsWith("/checkout")&&
   <div className="fixed bottom-20 md:bottom-6 right-3 sm:right-6 z-[58] max-w-xs bg-white rounded-3xl border border-violet-100 shadow-2xl p-3.5"
    role="status" aria-label="Cart reminder">
    <div className="flex items-start gap-3">
     <span className="w-10 h-10 rounded-2xl bg-violet-50 text-violet-600 grid place-items-center shrink-0">
      <ShoppingCart size={19}/></span>
     <span className="flex-1 min-w-0">
      <span className="block text-sm font-black">Your cart is waiting</span>
      <span className="block text-xs text-zinc-500 mt-0.5">
       {count} item{count>1?"s":""} · {fmt(total)} — prices are checked live at checkout.</span></span>
     <button aria-label="Dismiss cart reminder" onClick={dismissCartRemind}
      className="p-1 text-zinc-400 shrink-0"><X size={16}/></button></div>
    <div className="mt-3 flex gap-2">
     <Link href="/checkout" onClick={dismissCartRemind}
      className="grad text-white text-xs font-black rounded-full px-4 h-9 inline-flex items-center">Go to checkout</Link>
     <Link href="/cart" onClick={dismissCartRemind}
      className="border border-violet-100 text-xs font-black rounded-full px-4 h-9 inline-flex items-center">View cart</Link>
    </div></div>}
  {showTop&&<button onClick={()=>window.scrollTo({top:0,behavior:"smooth"})}
   aria-label="Back to top"
   className="fixed bottom-40 md:bottom-6 left-4 z-[60] bg-zinc-900 text-white rounded-full p-3 shadow-2xl">
   <ArrowUp size={18}/></button>}
  {compare.length>0&&!openCompare&&<div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[55] bg-zinc-900 text-white rounded-full pl-4 pr-2 py-2 flex items-center gap-3 shadow-2xl">
   <span className="text-sm font-bold inline-flex items-center gap-1.5"><Scale size={16}/>{compare.length} to compare</span>
   <button disabled={compare.length<2} onClick={()=>setOpenCompare(true)}
    className="grad rounded-full px-4 h-8 text-sm font-black disabled:opacity-40">Compare</button>
   <button aria-label="Clear compare" onClick={()=>setCompare([])} className="p-1"><X size={16}/></button>
  </div>}
  {openCompare&&<div className="fixed inset-0 z-[65] bg-black/50 grid place-items-end sm:place-items-center p-0 sm:p-4"
   onClick={()=>setOpenCompare(false)}>
   <div onClick={e=>e.stopPropagation()}
    className="bg-white w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5">
    <div className="flex items-center justify-between">
     <h2 className="font-black text-lg">Compare products</h2>
     <button aria-label="Close" onClick={()=>setOpenCompare(false)}><X/></button></div>
    <div className="mt-4 overflow-x-auto"><table className="w-full text-sm min-w-[520px]">
     <thead><tr><th className="text-left p-2 text-zinc-400 font-semibold"></th>
      {compare.map((p:any)=><th key={p.id} className="p-2 align-top text-left">
       <Link href={`/product/${p.id}`} onClick={()=>setOpenCompare(false)}>
        <img src={thumb(p.imageUrl,350)} alt="" loading="lazy" decoding="async" className="w-24 h-24 object-cover rounded-2xl bg-zinc-50"/>
        <span className="block mt-2 font-semibold line-clamp-2">{p.name}</span></Link></th>)}</tr></thead>
     <tbody>
      {[["Price",(p:any)=>fmt(p.priceCents)],
        ["Discount",(p:any)=>disc(p)?`-${disc(p)}%`:"—"],
        ["Rating",(p:any)=>p.rating?`${p.rating} ★`:"—"],
        ["Sold",(p:any)=>p.soldCount?Number(p.soldCount).toLocaleString():"—"],
        ["Category",(p:any)=>p.category||"—"],
        ["Brand",(p:any)=>p.brand||"—"],
        ["Delivery",(p:any)=>p.freeDelivery?"Free delivery":"Delivery fee added at checkout"]].map(([label,fn]:any)=>
       <tr key={label} className="border-t">
        <td className="p-2 font-bold text-zinc-500">{label}</td>
        {compare.map((p:any)=><td key={p.id} className="p-2 font-semibold">{fn(p)}</td>)}
       </tr>)}
     </tbody></table></div>
    <Button className="mt-4 w-full" variant="outline"
     onClick={()=>{setCompare([]);setOpenCompare(false);}}>Clear compare</Button>
   </div></div>}
 </>;
}
