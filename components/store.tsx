"use client"; import { createContext, useContext, useEffect, useState } from "react";
export type CartItem={id:string;name:string;priceCents:number;imageUrl:string;qty:number};
const Ctx=createContext<any>(null);
export function StoreProvider({children}:{children:React.ReactNode}){
 const [cart,setCart]=useState<CartItem[]>([]); const [wish,setWish]=useState<string[]>([]);
 useEffect(()=>{ try{ setCart(JSON.parse(localStorage.getItem("ms-cart")||"[]")); setWish(JSON.parse(localStorage.getItem("ms-wish")||"[]")); }catch{} },[]);
 useEffect(()=>{ try{localStorage.setItem("ms-cart",JSON.stringify(cart));localStorage.setItem("ms-wish",JSON.stringify(wish));}catch{} },[cart,wish]);
 const add=(p:any,qty=1)=>setCart(c=>{const f=c.find(i=>i.id===p.id); return f?c.map(i=>i.id===p.id?{...i,qty:i.qty+qty}:i):[...c,{id:p.id,name:p.name,priceCents:p.priceCents,imageUrl:p.imageUrl,qty}]}); 
 return <Ctx.Provider value={{cart,setCart,add,wish,toggleWish:(id:string)=>setWish(w=>w.includes(id)?w.filter(x=>x!==id):[...w,id]),count:cart.reduce((s,i)=>s+i.qty,0),total:cart.reduce((s,i)=>s+i.priceCents*i.qty,0)}}>{children}</Ctx.Provider>;
}
export const useStore=()=>useContext(Ctx);
