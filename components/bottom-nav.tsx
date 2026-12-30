"use client"; import Link from "next/link"; import { usePathname } from "next/navigation";
import { Home, LayoutGrid, ShoppingBag, PackageSearch, Heart } from "lucide-react";
import { useStore } from "./store";
// Mobile bottom navigation (marketplace style). Desktop par top header hai.
export function BottomNav(){
 const path=usePathname(); const s=useStore()||{}; const {count=0,t=(k:string)=>k}=s;
 const item=(active:boolean)=>`flex-1 min-h-16 flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-bold ${active?"nav-active text-violet-700":"text-zinc-500"}`;
 return <nav aria-label="Main" className="bottom-nav fixed bottom-0 inset-x-0 z-40 md:hidden flex px-1 pb-[env(safe-area-inset-bottom)]">
  <Link href="/" aria-current={path==="/"?"page":undefined} className={item(path==="/")}><span className="nav-pill"><Home size={21}/></span>{t("home")}</Link>
  <Link href="/categories" aria-current={path?.startsWith("/categories")?"page":undefined} className={item(path?.startsWith("/categories"))}><span className="nav-pill"><LayoutGrid size={21}/></span>{t("categories")}</Link>
  <Link href="/cart" className={`${item(path?.startsWith("/cart")||path?.startsWith("/checkout"))} relative`}>
   <span className="nav-pill relative"><ShoppingBag size={21}/>{count>0&&<span className="absolute -top-1.5 -right-2.5 grad text-white text-[10px] font-bold rounded-full min-w-4.5 h-4.5 grid place-items-center px-1">{count}</span>}</span>{t("cart")}</Link>
  <Link href="/track" aria-current={path?.startsWith("/track")?"page":undefined} className={item(path?.startsWith("/track"))}><span className="nav-pill"><PackageSearch size={21}/></span>{t("track")}</Link>
  <Link href="/wishlist" aria-current={path?.startsWith("/wishlist")?"page":undefined} className={item(path?.startsWith("/wishlist"))}><span className="nav-pill"><Heart size={21}/></span>{t("wishlist")}</Link>
 </nav>;
}
