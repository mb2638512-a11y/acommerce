"use client"; import { useEffect, useState } from "react"; import Link from "next/link"; import { useStore } from "@/components/store"; import { money } from "@/lib/utils"; import { Button } from "@/components/ui/button";
export default function Wishlist(){ const {wish,add}=useStore(); const [list,setList]=useState<any[]>([]);
 useEffect(()=>{ fetch("/api/products").then(r=>r.json()).then(d=>setList(d.products.filter((p:any)=>wish.includes(p.id)))); },[wish]);
 return <div className="mt-6"><h1 className="text-xl font-black">Wishlist</h1>{list.length===0?<p className="mt-4 text-zinc-500">Nothing saved yet. <Link className="underline" href="/">Browse products</Link></p>:
 <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">{list.map(p=><div key={p.id} className="bg-white rounded-2xl border overflow-hidden"><Link href={`/product/${p.id}`}><img src={p.imageUrl} alt={p.name} className="aspect-square w-full object-cover"/></Link><div className="p-3"><p className="text-sm font-semibold line-clamp-2">{p.name}</p><p className="font-black mt-1">{money(p.priceCents)}</p><Button size="sm" className="mt-2 w-full" onClick={()=>add(p)}>Add to cart</Button></div></div>)}</div>}</div>;
}
