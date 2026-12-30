"use client"; import Link from "next/link"; import { usePathname } from "next/navigation";
import { Home, LayoutGrid, ShoppingBag, PackageSearch, Heart } from "lucide-react";
import { useStore } from "./store";
// Mobile bottom navigation (marketplace style). Desktop par top header hai.
export function BottomNav(){
 const path=usePathname(); const s=useStore()||{}; const {count=0}=s;
 const item=(active:boolean)=>`flex-1 min-h-14 flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-bold ${active?"text-violet-700":"text-zinc-500"}`;
 return <nav className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white shadow-[0_-6px_24px_rgba(76,29,149,.08)] border-t border-violet-100 flex px-1 pb-[env(safe-area-inset-bottom)]">
  <Link href="/" className={item(path==="/")}><Home size={21}/>Home</Link>
  <Link href="/categories" className={item(path?.startsWith("/categories"))}><LayoutGrid size={21}/>Categories</Link>
  <Link href="/cart" className={`${item(path?.startsWith("/cart")||path?.startsWith("/checkout"))} relative`}>
   <span className="relative"><ShoppingBag size={21}/>{count>0&&<span className="absolute -top-1.5 -right-2.5 grad text-white text-[10px] font-bold rounded-full min-w-4.5 h-4.5 grid place-items-center px-1">{count}</span>}</span>Cart</Link>
  <Link href="/track" className={item(path?.startsWith("/track"))}><PackageSearch size={21}/>Track</Link>
  <Link href="/wishlist" className={item(path?.startsWith("/wishlist"))}><Heart size={21}/>Wishlist</Link>
 </nav>;
}
