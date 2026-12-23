"use client"; import Link from "next/link"; import { ShoppingBag, Heart, PackageSearch, ShieldCheck } from "lucide-react"; import { useStore } from "./store";
export function Header(){ const {count}=useStore()||{count:0};
 return <header className="sticky top-0 z-40 glass border-b border-violet-100"><div className="mx-auto max-w-7xl px-3 sm:px-6 h-14 flex items-center gap-3">
 <Link href="/" className="text-xl font-black tracking-tight"><span className="grad-text">Muse</span>shop</Link>
 <span className="hidden md:inline-flex items-center gap-1 text-xs text-zinc-500"><ShieldCheck size={14}/> Secure shopping</span>
 <nav className="ml-auto flex items-center gap-1 text-sm">
 <Link href="/track" className="p-2 rounded-full hover:bg-violet-50" aria-label="Track order"><PackageSearch size={20}/></Link>
 <Link href="/wishlist" className="p-2 rounded-full hover:bg-violet-50" aria-label="Wishlist"><Heart size={20}/></Link>
 <Link href="/checkout" className="relative p-2 rounded-full hover:bg-violet-50" aria-label="Cart"><ShoppingBag size={20}/>{count>0&&<span className="absolute -top-0.5 -right-0.5 grad text-white text-[10px] font-bold rounded-full min-w-5 h-5 grid place-items-center px-1">{count}</span>}</Link>
 </nav></div></header>;
}
