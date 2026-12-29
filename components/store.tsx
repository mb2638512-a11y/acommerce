"use client"; import { createContext, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { blendKbps, decideSaver, kbpsFrom, kbpsFromType, transferKbps } from "@/lib/net";
import { countryInfo, isSupportedCountry } from "@/lib/countries";
import { money } from "@/lib/utils";
export type CartItem={id:string;name:string;priceCents:number;imageUrl:string;qty:number;skuId?:string;variantLabel?:string};
export type WishItem={id:string;name:string;priceCents:number;imageUrl:string;rating?:number;soldCount?:number;category?:string;addedAt:string};
const Ctx=createContext<any>(null);
const keyOf=(i:{id:string;skuId?:string})=>`${i.id}|${i.skuId||""}`;
const load=(k:string,f:any)=>{ try{ return JSON.parse(localStorage.getItem(k)||"null")??f; }catch{ return f; } };
export function StoreProvider({children}:{children:React.ReactNode}){
 const [cart,setCart]=useState<CartItem[]>([]); const [wish,setWish]=useState<string[]>([]);
 const [wishItems,setWishItems]=useState<WishItem[]>([]);
 const [saved,setSaved]=useState<CartItem[]>([]);
 const [compare,setCompare]=useState<any[]>([]);
 const [cartOpen,setCartOpen]=useState(false);
 // Mulk/currency: pehli dafa auto-detect (server cf-ipcountry), phir user
 // ki pasand save. Cookie har API ko wahi mulk deti hai, is liye badalne
 // par reload — har page (home/search/deals/product/cart) ek hi mulk par.
 // Qeemat base USD cents hai; fmt() mulk ki currency mein asal rate se
 // dikhata hai, rate na mile to USD hi (andaza rate kabhi nahi).
 const [country,setCountryState]=useState("PK");
 const [fx,setFx]=useState<{rate:number|null;date:string|null;stale:boolean}>({rate:null,date:null,stale:false});
 const info=countryInfo(country);
 useEffect(()=>{
   let saved=""; try{ saved=localStorage.getItem("ms-country")||""; }catch{}
   const applyLocale=(code:string,rate:any,date:any,stale:any)=>{
     setCountryState(code);
     setFx({rate:typeof rate==="number"&&rate>0?rate:null,date:date||null,stale:!!stale});
     try{ document.cookie=`ms_country=${code}; path=/; max-age=${365*24*3600}; samesite=lax`; }catch{}
   };
   if(isSupportedCountry(saved)){
     applyLocale(saved.toUpperCase(),null,null,false);
     fetch(`/api/locale?country=${saved.toUpperCase()}`).then(r=>r.json())
       .then(d=>applyLocale(d.country,d.rate,d.rateDate,d.rateStale)).catch(()=>{});
   }else{
     fetch("/api/locale").then(r=>r.json()).then(d=>{
       applyLocale(d.country,d.rate,d.rateDate,d.rateStale);
       try{ localStorage.setItem("ms-country",d.country); }catch{}
       // Pehla load PK par tha aur asal mulk aur nikla: ek dafa reload
       // taake products/offer bhi usi mulk ke aayen.
       if(d.country!=="PK"&&!sessionStorage.getItem("ms-locale-reloaded")){
         sessionStorage.setItem("ms-locale-reloaded","1"); location.reload(); }
     }).catch(()=>{});
   }
 },[]);
 const setCountry=(code:string)=>{
   if(!isSupportedCountry(code)||code===country) return;
   try{ localStorage.setItem("ms-country",code);
     document.cookie=`ms_country=${code}; path=/; max-age=${365*24*3600}; samesite=lax`; }catch{}
   location.reload();
 };
 const fmt=(cents:number)=>{
   if(info.currency==="USD"||!fx.rate) return money(cents);
   try{ return new Intl.NumberFormat(info.locale,{style:"currency",currency:info.currency,
     maximumFractionDigits:["JPY","KRW","VND","IDR","CLP","COP"].includes(info.currency)?0:2})
     .format((cents/100)*fx.rate); }
   catch{ return `${info.currency} ${((cents/100)*fx.rate).toFixed(2)}`; }
 };
 // Data Saver sirf system ka kaam hai — user ko koi button/indicator nahi.
 // Net speed khud track hoti hai: 500 Kbps se neeche ON, upar OFF (650 se
 // upar ja kar, taake baar baar on/off na ho). Speed ke zariye:
 // navigator.connection (downlink/effectiveType/saveData), asal image/API
 // load timing, aur zaroorat par 32KB ki halki probe file (3 minute mein
 // ek dafa se zyada nahi). Har 30 second, page change aur net change par
 // dobara check; mode badle to images/page size/banner/video foran naye
 // hisaab se, page reload nahi hota.
 const [dataSaver,setDataSaver]=useState(false);
 const saverRef=useRef(false);
 const sampleRef=useRef<{kbps:number;at:number}|null>(null);
 const probeAtRef=useRef(0);
 const pendingRef=useRef<{want:boolean;count:number}|null>(null);
 const pathname=usePathname();
 useEffect(()=>{
   try{localStorage.removeItem("ms-datasaver");}catch{} // purana manual toggle khatam
   const conn=()=>(navigator as any).connection;
   const estimate=():number|null=>{
     const s=sampleRef.current;
     if(s&&Date.now()-s.at<120_000) return s.kbps;
     const c=conn();
     if(c?.downlink) return c.downlink*1000; // Mbps -> Kbps
     return kbpsFromType(c?.effectiveType);
   };
   const apply=(force=false)=>{
     const c=conn();
     if(!navigator.onLine){ // offline: halka mode hi behtar
       saverRef.current=true; setDataSaver(true); return; }
     const want=decideSaver(saverRef.current,estimate(),!!c?.saveData);
     if(want===null||want===saverRef.current){ pendingRef.current=null; return; }
     // Hadd ke qareeb speed par ek reading par na badlo — do lagataar
     // readings ek hi taraf hon tab badlo. Bohat sust/tez par foran.
     const kbps=estimate();
     const extreme=!!c?.saveData||(kbps!==null&&(kbps<900||kbps>3000));
     if(!force&&!extreme){
       const p=pendingRef.current;
       if(!p||p.want!==want){ pendingRef.current={want,count:1}; return; }
       if(p.count<1){ pendingRef.current={want,count:p.count+1}; return; }
     }
     pendingRef.current=null;
     saverRef.current=want; setDataSaver(want);
   };
   const probe=async()=>{
     if(document.visibilityState!=="visible"||!navigator.onLine) return;
     if(Date.now()-probeAtRef.current<180_000) return;
     // Asal samples ya downlink mil raha ho to probe par net kharch nahi.
     const s=sampleRef.current;
     if((s&&Date.now()-s.at<120_000)||conn()?.downlink) return;
     probeAtRef.current=Date.now();
     try{
       const url=`/net-probe.txt?r=${Date.now()}`;
       const t0=performance.now();
       const r=await fetch(url,{cache:"no-store"});
       const buf=await r.arrayBuffer();
       // Latency alag: sirf download phase (responseStart->responseEnd) gino,
       // warna chhoti file par tez net bhi sust lagega.
       const entry=performance.getEntriesByName(new URL(url,location.href).href)
         .pop() as PerformanceResourceTiming|undefined;
       const kbps=entry&&entry.responseStart>0
         ?transferKbps(entry.transferSize||buf.byteLength,entry.responseStart,entry.responseEnd)
         :kbpsFrom(buf.byteLength,performance.now()-t0);
       if(kbps) sampleRef.current={kbps:blendKbps(sampleRef.current?.kbps??null,kbps)!,at:Date.now()};
     }catch{ /* probe fail = sust/offline, apply sambhal lega */ }
     apply(true);
   };
   const check=()=>{ apply(); probe(); };
   // Asal loads se speed seekho: bari image/API kitni dair mein aayi.
   let observer:PerformanceObserver|null=null;
   try{
     observer=new PerformanceObserver(list=>{
       for(const e of list.getEntries() as PerformanceResourceTiming[]){
         if(e.name.includes("net-probe")) continue;
         const phase=e.responseEnd-e.responseStart;
         if(e.transferSize<30_000||phase<80) continue;
         const kbps=transferKbps(e.transferSize,e.responseStart,e.responseEnd);
         if(kbps) sampleRef.current=
           {kbps:blendKbps(sampleRef.current?.kbps??null,kbps)!,at:Date.now()};
       }
       apply();
     });
     observer.observe({type:"resource",buffered:true});
   }catch{}
   apply(true);
   const firstProbe=setTimeout(probe,2500); // pehla load na roko
   const tick=setInterval(check,30_000);
   const c=conn();
   const onConn=()=>check();
   const onVis=()=>{ if(document.visibilityState==="visible") check(); };
   c?.addEventListener?.("change",onConn);
   window.addEventListener("online",onConn);
   window.addEventListener("offline",onConn);
   document.addEventListener("visibilitychange",onVis);
   checkRef.current=check;
   return ()=>{ clearTimeout(firstProbe); clearInterval(tick);
     observer?.disconnect();
     c?.removeEventListener?.("change",onConn);
     window.removeEventListener("online",onConn);
     window.removeEventListener("offline",onConn);
     document.removeEventListener("visibilitychange",onVis); };
 },[]);
 const checkRef=useRef<()=>void>(()=>{});
 // Page change par bhi net dobara dekho (probe apni 3-minute hadd par hai).
 useEffect(()=>{ checkRef.current(); },[pathname]);
 const [toasts,setToasts]=useState<{id:number;text:string}[]>([]);
 const toastId=useRef(0);
 const toast=(text:string)=>{ const id=++toastId.current;
   setToasts(t=>[...t.slice(-2),{id,text}]);
   setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),2600); };
 useEffect(()=>{ setCart(load("ms-cart",[])); setWish(load("ms-wish",[]));
   setWishItems(load("ms-wish-items",[])); setSaved(load("ms-saved-later",[]));
   setCompare(load("ms-compare",[])); },[]);
 useEffect(()=>{ try{localStorage.setItem("ms-cart",JSON.stringify(cart));
   localStorage.setItem("ms-wish",JSON.stringify(wish));
   localStorage.setItem("ms-wish-items",JSON.stringify(wishItems));
   localStorage.setItem("ms-saved-later",JSON.stringify(saved));
   localStorage.setItem("ms-compare",JSON.stringify(compare));}catch{} },
  [cart,wish,wishItems,saved,compare]);
 const add=(p:any,qty=1,openDrawer=false)=>{
   const item:CartItem={id:p.id,name:p.name,priceCents:p.priceCents,imageUrl:p.imageUrl,qty,
     ...(p.skuId?{skuId:p.skuId}:{}),...(p.variantLabel?{variantLabel:p.variantLabel}:{})};
   setCart(c=>{const f=c.find(i=>keyOf(i)===keyOf(item));
     return f?c.map(i=>keyOf(i)===keyOf(item)?{...i,qty:Math.min(99,i.qty+qty)}:i):[...c,item];});
   if(openDrawer) setCartOpen(true); else toast("Added to cart");
 };
 const setQty=(item:CartItem,qty:number)=>setCart(c=>qty<1
   ?c.filter(i=>keyOf(i)!==keyOf(item))
   :c.map(i=>keyOf(i)===keyOf(item)?{...i,qty:Math.min(99,qty)}:i));
 const remove=(item:CartItem)=>setCart(c=>c.filter(i=>keyOf(i)!==keyOf(item)));
 // Save for later: cart se hata kar alag list, wapas cart mein bhi aa sakta hai.
 const saveForLater=(item:CartItem)=>{ remove(item);
   setSaved(s=>s.some(i=>keyOf(i)===keyOf(item))?s:[...s,item]); toast("Saved for later"); };
 const moveToCart=(item:CartItem)=>{ setSaved(s=>s.filter(i=>keyOf(i)!==keyOf(item)));
   add(item,item.qty,true); };
 const removeSaved=(item:CartItem)=>setSaved(s=>s.filter(i=>keyOf(i)!==keyOf(item)));
 // Wishlist price snapshot: add karte waqt qeemat save, baad mein kam ho to
 // "Price dropped" badge (asal qeemat dobara check karke).
 const toggleWish=(id:string,p?:any)=>{
   if(wish.includes(id)){ setWish(w=>w.filter(x=>x!==id));
     setWishItems(w=>w.filter(x=>x.id!==id)); toast("Removed from wishlist"); }
   else{ setWish(w=>[...w,id]);
     if(p) setWishItems(w=>[...w.filter(x=>x.id!==id),
       {id,name:p.name,priceCents:p.priceCents,imageUrl:p.imageUrl,rating:p.rating,
        soldCount:p.soldCount,category:p.category,addedAt:new Date().toISOString()}]);
     toast("Saved to wishlist"); }
 };
 const toggleCompare=(p:any)=>{
   if(compare.some(x=>x.id===p.id)){ setCompare(c=>c.filter(x=>x.id!==p.id)); return; }
   if(compare.length>=3){ toast("Compare up to 3 products"); return; }
   setCompare(c=>[...c,{id:p.id,name:p.name,priceCents:p.priceCents,
     compareAtCents:p.compareAtCents,imageUrl:p.imageUrl,rating:p.rating,
     soldCount:p.soldCount,category:p.category,brand:p.brand}]);
   toast("Added to compare");
 };
 return <Ctx.Provider value={{cart,setCart,add,setQty,remove,cartOpen,setCartOpen,
   saved,saveForLater,moveToCart,removeSaved,
   wish,wishItems,toggleWish,compare,setCompare,toggleCompare,toast,
   dataSaver,country,setCountry,countryName:info.name,currency:info.currency,
   fxRate:fx.rate,fxDate:fx.date,fxStale:fx.stale,fmt,fmtUsd:money,
   count:cart.reduce((s,i)=>s+i.qty,0),
   total:cart.reduce((s,i)=>s+i.priceCents*i.qty,0)}}>
   {children}
   <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[70] grid gap-2 pointer-events-none" aria-live="polite">
    {toasts.map(t=><div key={t.id} className="bg-zinc-900 text-white text-sm font-semibold rounded-full px-4 py-2.5 shadow-2xl text-center">{t.text}</div>)}
   </div>
 </Ctx.Provider>;
}
export const useStore=()=>useContext(Ctx);
