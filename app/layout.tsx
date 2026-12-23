import "./globals.css"; import Link from "next/link"; import { StoreProvider } from "@/components/store"; import { Header } from "@/components/header";
export const metadata={title:"Museshop — Shop Smart, Live Better",description:"Museshop: quality products, honest prices, Cash on Delivery and fast delivery.",keywords:["Museshop","online shopping","dropshipping","COD"]};
export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><StoreProvider><Header/><main className="mx-auto max-w-7xl px-3 sm:px-6 pb-24">{children}</main>
 <footer className="border-t bg-white"><div className="mx-auto max-w-7xl px-6 py-10 grid gap-6 sm:grid-cols-3 text-sm text-zinc-600">
 <div><p className="text-lg font-extrabold grad-text">Museshop</p><p>Quality products, honest prices, delivered to your door.</p></div>
 <div><p className="font-bold text-zinc-900">Shop</p><Link className="block" href="/">Home</Link><Link className="block" href="/track">Track order</Link><Link className="block" href="/wishlist">Wishlist</Link></div>
 <div><p className="font-bold text-zinc-900">Payments</p><p>Cash on Delivery</p><p>Bank transfer</p></div></div></footer></StoreProvider></body></html>;
}
