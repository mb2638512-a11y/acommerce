"use client"; import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellRing, PackageSearch, RefreshCw, X } from "lucide-react";
import { useStore } from "./store";
import { APP_VERSION } from "@/lib/version";

// In-app notifications center — sirf asal khabrein: wishlist price
// drop (live qeemat check), is device ke orders ka asal status, aur
// naya version. Koi fake promo/spam nahi. Read halat device par.
type Note = { id: string; kind: "drop" | "order" | "update";
  title: string; body: string; href: string };

export function Notifications(){
 const s=useStore()||{};
 const {wishItems=[],fmt=(c:number)=>"$"+(c/100).toFixed(2),
   t=(k:string)=>k}=s;
 const [open,setOpen]=useState(false);
 const [notes,setNotes]=useState<Note[]>([]);
 const [read,setRead]=useState<string[]>([]);
 useEffect(()=>{ try{ setRead(JSON.parse(
   localStorage.getItem("ms-notes-read")||"[]")); }catch{} },[]);
 useEffect(()=>{ let live=true;
  (async()=>{
   const out:Note[]=[];
   // Price drops: saved qeemat se asal live qeemat kam ho tabhi.
   for(const w of (wishItems||[]).slice(0,12)){
     try{
       const d=await (await fetch(
         `/api/products?id=${encodeURIComponent(w.id)}`)).json();
       if(d.product&&w.priceCents&&d.product.priceCents<w.priceCents)
         out.push({id:`drop:${w.id}:${d.product.priceCents}`,kind:"drop",
           title:t("priceDrop"),
           body:`${w.name} — ${fmt(w.priceCents)} → ${fmt(d.product.priceCents)}`,
           href:`/product/${w.id}`});
     }catch{}
   }
   // Order status: is device par rakhe orders ka asal status.
   try{
     const mine=JSON.parse(localStorage.getItem("ms-my-orders")||"[]");
     for(const o of mine.slice(0,5)){
       try{
         const d=await (await fetch(
           `/api/track?id=${encodeURIComponent(o.id)}`)).json();
         if(d.order) out.push({id:`order:${o.id}:${d.order.status}`,
           kind:"order",title:t("orderUpdate"),
           body:`${o.id} — ${String(d.order.status).replace(/_/g," ")}`,
           href:`/track?order=${o.id}`});
       }catch{}
     }
   }catch{}
   // Update: server version is page se naya ho tabhi.
   try{
     const d=await (await fetch("/api/version",{cache:"no-store"})).json();
     const newer=(a:string,b:string)=>{ const x=a.split(".").map(Number),
       y=b.split(".").map(Number);
       for(let i=0;i<3;i++){ if((x[i]||0)!==(y[i]||0))
         return (x[i]||0)>(y[i]||0); } return false; };
     if(d.version&&newer(d.version,APP_VERSION))
       out.push({id:`update:${d.version}`,kind:"update",
         title:t("updateAvailable"),body:`Museshop v${d.version}`,href:"/"});
   }catch{}
   if(live) setNotes(out);
  })();
  return ()=>{live=false;};
 },[(wishItems||[]).map((w:any)=>w.id).join(",")]); // eslint-disable-line
 const unread=notes.filter(n=>!read.includes(n.id)).length;
 const markAll=()=>{ const ids=notes.map(n=>n.id); setRead(ids);
   try{localStorage.setItem("ms-notes-read",JSON.stringify(ids));}catch{} };
 const icon=(k:Note["kind"])=>k==="drop"?<BellRing size={17}/>
   :k==="order"?<PackageSearch size={17}/>:<RefreshCw size={17}/>;
 return <span className="relative">
  <button onClick={()=>setOpen(o=>!o)} aria-expanded={open}
   aria-label={t("notifications")}
   className="relative h-11 w-11 grid place-items-center rounded-full hover:bg-violet-50">
   <Bell size={20}/>
   {unread>0&&<span className="absolute -top-0.5 -right-0.5 bg-rose-600 text-white text-[10px] font-bold rounded-full min-w-5 h-5 grid place-items-center px-1">{unread}</span>}
  </button>
  {open&&<span className="absolute right-0 top-12 z-[70] w-[min(92vw,360px)] bg-white rounded-3xl border border-violet-100 shadow-2xl p-3 grid gap-1 text-left">
   <span className="flex items-center justify-between px-1.5 py-1">
    <b className="text-sm">{t("notifications")}</b>
    <span className="flex items-center gap-2">
     {notes.length>0&&<button onClick={markAll}
       className="text-xs font-black text-violet-700 underline">
       {t("markAllRead")}</button>}
     <button aria-label="Close notifications" onClick={()=>setOpen(false)}>
      <X size={16}/></button>
    </span></span>
   {notes.length===0
    ?<span className="px-1.5 py-4 text-sm text-zinc-500">
      {t("noNotifications")}</span>
    :notes.map(n=><Link key={n.id} href={n.href}
      onClick={()=>{ setOpen(false);
        const ids=[...new Set([...read,n.id])]; setRead(ids);
        try{localStorage.setItem("ms-notes-read",JSON.stringify(ids));}catch{} }}
      className={`flex gap-2.5 rounded-2xl px-2.5 py-2.5 hover:bg-violet-50 ${read.includes(n.id)?"opacity-60":""}`}>
      <span className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 grid place-items-center shrink-0">
       {icon(n.kind)}</span>
      <span className="min-w-0">
       <b className="block text-sm">{n.title}</b>
       <span className="block text-xs text-zinc-500 line-clamp-2">{n.body}</span>
      </span></Link>)}
  </span>}
 </span>;
}
