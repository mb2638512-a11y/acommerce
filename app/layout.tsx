import "./globals.css"; import Link from "next/link"; import { StoreProvider } from "@/components/store"; import { Header } from "@/components/header";
export const metadata={title:"Museshop",description:"Museshop: quality products, honest prices, secure card payment.",keywords:["Museshop","online shopping","dropshipping","card payment"]};
export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><StoreProvider><Header/><main className="mx-auto max-w-7xl px-3 sm:px-6 pb-24">{children}</main>
 <footer className="border-t bg-white"><div className="mx-auto max-w-7xl px-6 py-10 grid gap-6 sm:grid-cols-4 text-sm text-zinc-600">
 <div><p className="text-lg font-extrabold grad-text">Museshop</p><p>Quality products, honest prices, delivered to your door.</p></div>
 <div><p className="font-bold text-zinc-900">Shop</p><Link className="block" href="/">Home</Link><Link className="block" href="/track">Track order</Link><Link className="block" href="/wishlist">Wishlist</Link></div>
 <div><p className="font-bold text-zinc-900">Support</p><Link className="block" href="/contact">Contact us</Link><Link className="block" href="/refund-policy">Refund Policy</Link><Link className="block" href="/shipping-policy">Shipping Policy</Link></div>
 <div><p className="font-bold text-zinc-900">Legal</p><Link className="block" href="/terms">Terms of Service</Link><Link className="block" href="/privacy-policy">Privacy Policy</Link><p className="mt-2">Secure prepaid payment</p></div></div></footer></StoreProvider></body></html>;
}
