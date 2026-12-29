"use client"; import { useEffect, useState } from "react"; import Link from "next/link";
import { ArrowUp, Moon, Sun, X, Scale, Download, WifiOff } from "lucide-react";
import { usePathname } from "next/navigation";
import { useStore } from "./store"; import { money, thumb } from "@/lib/utils"; import { Button } from "@/components/ui/button";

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

export function Chrome(){
 const path=usePathname()||"";
 const {compare=[],setCompare}=useStore()||{};
 const [showTop,setShowTop]=useState(false);
 const [installEvt,setInstallEvt]=useState<any>(null);
 const [installHidden,setInstallHidden]=useState(true);
 const [offline,setOffline]=useState(false);
 const [openCompare,setOpenCompare]=useState(false);
 useEffect(()=>{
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
   if("serviceWorker" in navigator)
     navigator.serviceWorker.register("/sw.js").catch(()=>{});
   return ()=>{ window.removeEventListener("scroll",onScroll);
     window.removeEventListener("beforeinstallprompt",onInstall);
     window.removeEventListener("online",onOn);
     window.removeEventListener("offline",onOff); };
 },[]);
 const disc=(p:any)=>p.compareAtCents>p.priceCents
   ?Math.round((1-p.priceCents/p.compareAtCents)*100):0;
 return <>
  {offline&&<div className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] bg-zinc-900 text-white text-xs font-bold rounded-full px-4 py-2 inline-flex items-center gap-2 shadow-2xl">
   <WifiOff size={14}/>You are offline. Saved pages still work.</div>}
  {installEvt&&!installHidden&&!path.startsWith("/product")&&!path.startsWith("/checkout")&&
   <div className="fixed bottom-[5.5rem] md:bottom-6 right-3 z-[60] flex items-center gap-1">
    <button onClick={async()=>{ installEvt.prompt();
      await installEvt.userChoice.catch(()=>{}); setInstallEvt(null); }}
     className="grad text-white text-xs font-black rounded-full px-3.5 h-10 inline-flex items-center gap-1.5 shadow-2xl">
     <Download size={15}/>Install app</button>
    <button aria-label="Dismiss install" onClick={()=>{ setInstallHidden(true);
      try{localStorage.setItem("ms-install-dismissed",String(Date.now()));}catch{} }}
     className="bg-zinc-900 text-white rounded-full p-2 shadow-2xl"><X size={14}/></button>
   </div>}
  {showTop&&<button onClick={()=>window.scrollTo({top:0,behavior:"smooth"})}
   aria-label="Back to top"
   className="fixed bottom-20 md:bottom-6 left-4 z-[60] bg-zinc-900 text-white rounded-full p-3 shadow-2xl">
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
      {[["Price",(p:any)=>money(p.priceCents)],
        ["Discount",(p:any)=>disc(p)?`-${disc(p)}%`:"—"],
        ["Rating",(p:any)=>p.rating?`${p.rating} ★`:"—"],
        ["Sold",(p:any)=>p.soldCount?Number(p.soldCount).toLocaleString():"—"],
        ["Category",(p:any)=>p.category||"—"],
        ["Brand",(p:any)=>p.brand||"—"],
        ["Delivery",()=>"Free delivery"]].map(([label,fn]:any)=>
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
