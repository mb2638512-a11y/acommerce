"use client"; import { createContext, useContext, useEffect, useRef, useState } from "react";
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
 // Data Saver: slow net (saveData/2g/3g) par khud on, header toggle se manual
 // override localStorage mein yaad rehta hai.
 const [dataSaver,setDataSaver]=useState(false);
 const [saverAuto,setSaverAuto]=useState(false);
 useEffect(()=>{
   const conn=(navigator as any).connection;
   const slow=()=>!!conn&&(conn.saveData||/^(slow-)?(2g|3g)$/.test(conn.effectiveType||""));
   const apply=()=>{ const manual=localStorage.getItem("ms-datasaver");
     setSaverAuto(slow());
     setDataSaver(manual===null?slow():manual==="1"); };
   apply(); conn?.addEventListener?.("change",apply);
   return ()=>conn?.removeEventListener?.("change",apply);
 },[]);
 const toggleSaver=()=>{ const next=!dataSaver; setDataSaver(next);
   try{localStorage.setItem("ms-datasaver",next?"1":"0");}catch{}
   toast(next?"Data Saver on — lighter images":"Data Saver off"); };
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
   dataSaver,saverAuto,toggleSaver,
   count:cart.reduce((s,i)=>s+i.qty,0),
   total:cart.reduce((s,i)=>s+i.priceCents*i.qty,0)}}>
   {children}
   <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[70] grid gap-2 pointer-events-none" aria-live="polite">
    {toasts.map(t=><div key={t.id} className="bg-zinc-900 text-white text-sm font-semibold rounded-full px-4 py-2.5 shadow-2xl text-center">{t.text}</div>)}
   </div>
 </Ctx.Provider>;
}
export const useStore=()=>useContext(Ctx);
