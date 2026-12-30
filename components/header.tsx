"use client"; import Link from "next/link"; import { ShoppingBag, Heart, PackageSearch, ShieldCheck, X, Trash2, Truck } from "lucide-react"; import { useStore } from "./store"; import { thumb } from "@/lib/utils"; import { Button } from "@/components/ui/button"; import { ThemeToggle } from "./chrome"; import { Logo } from "./logo"; import { Notifications } from "./notifications";
export function Header(){ const s=useStore()||{}; const {count,cart=[],total=0,cartOpen,setCartOpen,setQty,remove,wish=[],saved=[],saveForLater,moveToCart,removeSaved,countryName="Pakistan",fmt=(c:number)=>"$"+(c/100).toFixed(2),lang="en",setLang,t=(k:string)=>k}=s;
 return <><header className="sticky top-0 z-40 glass header-bar"><div className="mx-auto max-w-7xl px-3 sm:px-6 h-14 flex items-center gap-3">
 <Logo/>
 <span className="hidden md:inline-flex items-center gap-1 text-xs text-zinc-500"><ShieldCheck size={14}/> Secure shopping</span>
 <nav className="hidden lg:flex items-center gap-4 ml-6 text-sm font-bold">
 <Link href="/deals" className="hover:text-violet-700">{t("deals")}</Link>
 <Link href="/free-delivery" className="hover:text-violet-700">{t("freeDelivery")}</Link>
 <Link href="/categories" className="hover:text-violet-700">{t("categories")}</Link>
 <Link href="/vouchers" className="hover:text-violet-700">{t("vouchers")}</Link>
 <Link href="/recent" className="hover:text-violet-700">{t("recent")}</Link>
 <Link href="/compare" className="hover:text-violet-700">{t("compare")}</Link>
 </nav>
 <nav className="ml-auto flex items-center gap-1 text-sm">
 <button onClick={()=>setLang?.(lang==="ur"?"en":"ur")}
   aria-label="Language: English or Roman Urdu"
   className="h-9 rounded-full border border-violet-100 px-2.5 text-[11px] font-black hover:bg-violet-50">
   {lang==="ur"?"EN":"Roman Urdu"}</button>
 <Notifications/>
 <ThemeToggle/>
 <Link href="/track" className="h-11 w-11 grid place-items-center rounded-full hover:bg-violet-50" aria-label="Track order"><PackageSearch size={20}/></Link>
 <Link href="/wishlist" className="relative h-11 w-11 grid place-items-center rounded-full hover:bg-violet-50" aria-label="Wishlist"><Heart size={20}/>{wish.length>0&&<span className="absolute -top-0.5 -right-0.5 bg-pink-600 text-white text-[10px] font-bold rounded-full min-w-5 h-5 grid place-items-center px-1">{wish.length}</span>}</Link>
 <button onClick={()=>setCartOpen?.(true)} className="relative h-11 w-11 grid place-items-center rounded-full hover:bg-violet-50" aria-label="Open cart"><ShoppingBag size={20}/>{count>0&&<span className="absolute -top-0.5 -right-0.5 grad text-white text-[10px] font-bold rounded-full min-w-5 h-5 grid place-items-center px-1">{count}</span>}</button>
 </nav></div></header>
 {cartOpen&&<div className="fixed inset-0 z-50 bg-black/40" onClick={()=>setCartOpen(false)}>
  <aside onClick={e=>e.stopPropagation()} className="drawer-in absolute right-0 top-0 h-full w-[88%] max-w-sm bg-white rounded-l-3xl flex flex-col shadow-2xl">
   <div className="flex items-center justify-between p-5 border-b"><h2 className="text-lg font-black">Your cart {count?`(${count})`:""}</h2>
   <button onClick={()=>setCartOpen(false)} aria-label="Close cart" className="h-11 w-11 grid place-items-center rounded-full hover:bg-violet-50"><X/></button></div>
   <div className="flex-1 overflow-y-auto p-5">
   {cart.length===0?<div className="text-center py-14"><ShoppingBag className="mx-auto text-zinc-300" size={44}/>
     <p className="mt-3 font-bold">Your cart is empty</p>
     <p className="text-sm text-zinc-500 mt-1">Add something you love and it will show up here.</p>
     <Link href="/" onClick={()=>setCartOpen(false)}><Button className="mt-4">Continue shopping</Button></Link></div>
   :cart.map((i:any)=><div key={`${i.id}|${i.skuId||""}`} className="flex gap-3 border-b py-3">
     <img src={thumb(i.imageUrl,160)} alt="" loading="lazy" decoding="async" className="w-16 h-16 rounded-xl object-cover bg-zinc-50"/>
     <div className="flex-1 min-w-0"><p className="font-semibold text-sm line-clamp-2">{i.name}</p>
     {i.variantLabel&&<p className="text-xs text-zinc-500">{i.variantLabel}</p>}
     <div className="mt-1 flex items-center gap-2">
      <div className="flex items-center border rounded-full text-sm">
       <button className="w-9 h-9" aria-label="Decrease" onClick={()=>setQty(i,i.qty-1)}>−</button>
       <span className="w-6 text-center font-bold">{i.qty}</span>
       <button className="w-9 h-9" aria-label="Increase" onClick={()=>setQty(i,i.qty+1)}>+</button></div>
      <b className="text-sm">{fmt(i.priceCents*i.qty)}</b></div></div>
     <div className="grid gap-1 justify-items-center">
     <button aria-label="Remove" onClick={()=>remove(i)}><Trash2 size={17} className="text-zinc-400"/></button>
     <button onClick={()=>saveForLater?.(i)} className="text-[10px] font-bold text-violet-700 underline whitespace-nowrap">Save later</button>
    </div></div>)}
   {saved.length>0&&<div className="mt-4"><h3 className="font-black text-sm">Saved for later</h3>
    {saved.map((i:any)=><div key={`saved|${i.id}|${i.skuId||""}`} className="flex gap-3 border-b py-3 items-center">
     <img src={thumb(i.imageUrl,160)} alt="" loading="lazy" decoding="async" className="w-12 h-12 rounded-xl object-cover bg-zinc-50"/>
     <div className="flex-1 min-w-0"><p className="font-semibold text-sm line-clamp-1">{i.name}</p>
      <b className="text-sm">{fmt(i.priceCents)}</b></div>
     <button onClick={()=>moveToCart?.(i)} className="text-xs font-black text-violet-700 underline">Move to cart</button>
     <button aria-label="Remove saved" onClick={()=>removeSaved?.(i)}><Trash2 size={15} className="text-zinc-400"/></button>
    </div>)}</div>}
   </div>
   {cart.length>0&&<div className="p-5 border-t space-y-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
    <p className="text-xs font-bold text-emerald-600 bg-emerald-50 rounded-full px-3 py-1.5 text-center">Delivery fee to {countryName} added at checkout</p>
    <p className="flex justify-between text-sm"><span>Subtotal</span><b>{fmt(total)}</b></p>
    <p className="flex justify-between text-sm"><span className="inline-flex items-center gap-1"><Truck size={14}/>Delivery</span><b>Added at checkout</b></p>
    <Link href="/checkout" onClick={()=>setCartOpen(false)}><Button size="lg" className="w-full">Checkout · {fmt(total)}</Button></Link>
    <Link href="/cart" onClick={()=>setCartOpen(false)} className="block text-center text-xs font-black text-violet-700 underline">Open full cart page</Link>
    <p className="text-[11px] text-center text-zinc-500">Secure prepaid payment · Order tracking included</p>
   </div>}
  </aside></div>}
 </>;
}
