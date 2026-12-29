"use client"; import { createContext, useContext, useEffect, useState } from "react";
export type CartItem={id:string;name:string;priceCents:number;imageUrl:string;qty:number;skuId?:string;variantLabel?:string};
const Ctx=createContext<any>(null);
const keyOf=(i:{id:string;skuId?:string})=>`${i.id}|${i.skuId||""}`;
export function StoreProvider({children}:{children:React.ReactNode}){
 const [cart,setCart]=useState<CartItem[]>([]); const [wish,setWish]=useState<string[]>([]);
 const [cartOpen,setCartOpen]=useState(false);
 useEffect(()=>{ try{ setCart(JSON.parse(localStorage.getItem("ms-cart")||"[]")); setWish(JSON.parse(localStorage.getItem("ms-wish")||"[]")); }catch{} },[]);
 useEffect(()=>{ try{localStorage.setItem("ms-cart",JSON.stringify(cart));localStorage.setItem("ms-wish",JSON.stringify(wish));}catch{} },[cart,wish]);
 const add=(p:any,qty=1,openDrawer=false)=>{
   const item:CartItem={id:p.id,name:p.name,priceCents:p.priceCents,imageUrl:p.imageUrl,qty,
     ...(p.skuId?{skuId:p.skuId}:{}),...(p.variantLabel?{variantLabel:p.variantLabel}:{})};
   setCart(c=>{const f=c.find(i=>keyOf(i)===keyOf(item));
     return f?c.map(i=>keyOf(i)===keyOf(item)?{...i,qty:Math.min(99,i.qty+qty)}:i):[...c,item];});
   if(openDrawer) setCartOpen(true);
 };
 const setQty=(item:CartItem,qty:number)=>setCart(c=>qty<1
   ?c.filter(i=>keyOf(i)!==keyOf(item))
   :c.map(i=>keyOf(i)===keyOf(item)?{...i,qty:Math.min(99,qty)}:i));
 const remove=(item:CartItem)=>setCart(c=>c.filter(i=>keyOf(i)!==keyOf(item)));
 return <Ctx.Provider value={{cart,setCart,add,setQty,remove,cartOpen,setCartOpen,
   wish,toggleWish:(id:string)=>setWish(w=>w.includes(id)?w.filter(x=>x!==id):[...w,id]),
   count:cart.reduce((s,i)=>s+i.qty,0),
   total:cart.reduce((s,i)=>s+i.priceCents*i.qty,0)}}>{children}</Ctx.Provider>;
}
export const useStore=()=>useContext(Ctx);
