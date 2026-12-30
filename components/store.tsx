"use client"; import { createContext, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { blendKbps, decideSaver, kbpsFrom, kbpsFromType, transferKbps } from "@/lib/net";
import { countryInfo, isSupportedCountry } from "@/lib/countries";
import { money } from "@/lib/utils";
import { translate, type Lang, type UiKey } from "@/lib/i18n";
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
 const [lang,setLangState]=useState<Lang>("en");
 const setLang=(l:Lang)=>{ setLangState(l); try{localStorage.setItem("ms-lang",l); document.documentElement.lang=l==="ur"?"ur":"en";}catch{} };
 const t=(k:UiKey)=>translate(lang,k);
 const [cartOpen,setCartOpen]=useState(false);
 // Mulk/currency backend khud pehchanta hai (Cloudflare cf-ipcountry) —
 // user ko koi selector/option nahi. Har API request par backend wahi
 // mulk supplier ko bhejta hai; frontend ko /api/locale se mulk/currency/
 // rate milta hai sirf display ke liye. Qeemat base USD cents hai; fmt()
 // mulk ki currency mein asal rate se dikhata hai, rate na mile to USD.
 const [country,setCountryState]=useState("PK");
 const [fx,setFx]=useState<{rate:number|null;date:string|null;stale:boolean}>({rate:null,date:null,stale:false});
 const info=countryInfo(country);
 useEffect(()=>{
   // Purana manual selector wala save saaf — ab mulk sirf backend se.
   try{ localStorage.removeItem("ms-country");
     document.cookie="ms_country=; path=/; max-age=0; samesite=lax"; }catch{}
   // Currency real-time auto: rate har 5 minute + tab wapas aane par
   // fresh; qeemat khud naye rate se badal jati hai (fmt fx se banta hai).
   // Checkout par final USD wahi jo us waqt ka rate dikha raha hai.
   const loadLocale=()=>fetch("/api/locale",{cache:"no-store"}).then(r=>r.json()).then(d=>{
     if(!isSupportedCountry(d.country)) return;
     setCountryState(d.country);
     setFx({rate:typeof d.rate==="number"&&d.rate>0?d.rate:null,
       date:d.rateDate||null,stale:!!d.rateStale});
   }).catch(()=>{});
   loadLocale();
   const id=setInterval(loadLocale,5*60_000);
   const onVis=()=>{ if(document.visibilityState==="visible") loadLocale(); };
   document.addEventListener("visibilitychange",onVis);
   window.addEventListener("focus",loadLocale);
   return ()=>{ clearInterval(id);
     document.removeEventListener("visibilitychange",onVis);
     window.removeEventListener("focus",loadLocale); };
 },[]);
 const fmt=(cents:number)=>{
   if(info.currency==="USD"||!fx.rate) return money(cents);
   // Saaf round qeemat (Boss): bari rate wali currency (PKR/INR/JPY…)
   // mein decimals nahi — Rs 689, Rs 688.93 kabhi nahi.
   const digits=fx.rate>=20?0:2;
   try{ return new Intl.NumberFormat(info.locale,{style:"currency",currency:info.currency,
     minimumFractionDigits:digits,maximumFractionDigits:digits})
     .format((cents/100)*fx.rate); }
   catch{ return `${info.currency} ${((cents/100)*fx.rate).toFixed(digits)}`; }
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
 useEffect(()=>{ try{ const l=localStorage.getItem("ms-lang"); if(l==="ur"){ setLangState("ur"); document.documentElement.lang="ur"; } }catch{} setCart(load("ms-cart",[])); setWish(load("ms-wish",[]));
   setWishItems(load("ms-wish-items",[])); setSaved(load("ms-saved-later",[]));
   const cmp=load("ms-compare",[]); setCompare(cmp);
   // Compare ki purani saved qeemat nahi chalegi (rate audit): asal
   // qeemat dobara la kar wahi dikhao jo detail par hai.
   if(Array.isArray(cmp)&&cmp.length) Promise.all(cmp.map((c:any)=>
     fetch(`/api/products?id=${encodeURIComponent(c.id)}`).then(r=>r.json())
       .then(d=>d.product?{...c,priceCents:d.product.priceCents,
         compareAtCents:d.product.compareAtCents,rating:d.product.rating,
         soldCount:d.product.soldCount,category:d.product.category,brand:d.product.brand,stock:d.product.stock,deliveryDays:d.product.deliveryDays,freeDelivery:d.product.freeDelivery}:c).catch(()=>c)))
     .then(fresh=>setCompare((cur:any[])=>cur.map(c=>
       fresh.find((f:any)=>f.id===c.id)||c))); },[]);
 useEffect(()=>{ try{localStorage.setItem("ms-cart",JSON.stringify(cart));
   localStorage.setItem("ms-wish",JSON.stringify(wish));
   localStorage.setItem("ms-wish-items",JSON.stringify(wishItems));
   localStorage.setItem("ms-saved-later",JSON.stringify(saved));
   localStorage.setItem("ms-compare",JSON.stringify(compare));}catch{} },
  [cart,wish,wishItems,saved,compare]);
 const touchCart=()=>{ try{localStorage.setItem("ms-cart-at",String(Date.now()));}catch{} };
 const add=(p:any,qty=1,openDrawer=false)=>{ touchCart();
   const item:CartItem={id:p.id,name:p.name,priceCents:p.priceCents,imageUrl:p.imageUrl,qty,
     ...(p.skuId?{skuId:p.skuId}:{}),...(p.variantLabel?{variantLabel:p.variantLabel}:{})};
   setCart(c=>{const f=c.find(i=>keyOf(i)===keyOf(item));
     return f?c.map(i=>keyOf(i)===keyOf(item)?{...i,qty:Math.min(99,i.qty+qty)}:i):[...c,item];});
   if(openDrawer) setCartOpen(true); else toast("Added to cart");
 };
 const setQty=(item:CartItem,qty:number)=>{ touchCart(); setCart(c=>qty<1
   ?c.filter(i=>keyOf(i)!==keyOf(item))
   :c.map(i=>keyOf(i)===keyOf(item)?{...i,qty:Math.min(99,qty)}:i)); };
 const remove=(item:CartItem)=>{ touchCart();
   setCart(c=>c.filter(i=>keyOf(i)!==keyOf(item))); };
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
     soldCount:p.soldCount,category:p.category,brand:p.brand,stock:p.stock,deliveryDays:p.deliveryDays,freeDelivery:p.freeDelivery}]);
   toast("Added to compare");
 };
 return <Ctx.Provider value={{cart,setCart,add,setQty,remove,cartOpen,setCartOpen,
   saved,saveForLater,moveToCart,removeSaved,
   wish,wishItems,toggleWish,compare,setCompare,toggleCompare,toast,lang,setLang,t,
   dataSaver,country,countryName:info.name,currency:info.currency,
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
