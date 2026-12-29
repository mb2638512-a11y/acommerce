import "./globals.css"; import Link from "next/link"; import { StoreProvider } from "@/components/store"; import { Header } from "@/components/header"; import { BottomNav } from "@/components/bottom-nav"; import { Chrome } from "@/components/chrome";
const SITE=process.env.NEXT_PUBLIC_SITE_URL||"https://museshop.omnitrade-agi.workers.dev";
export const metadata={metadataBase:new URL(SITE),
 title:{default:"Museshop — Quality products, honest prices",template:"%s — Museshop"},
 description:"Shop quality products at honest prices with free worldwide delivery, secure prepaid payment and order tracking on every parcel.",
 keywords:["Museshop","online shopping","free delivery","order tracking"],
 openGraph:{type:"website",siteName:"Museshop",url:SITE,
  title:"Museshop — Quality products, honest prices",
  description:"Free worldwide delivery, secure prepaid payment and order tracking on every parcel."},
 twitter:{card:"summary",title:"Museshop",description:"Quality products, honest prices, free worldwide delivery."},
 robots:{index:true,follow:true}};
export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en"><head>
 <link rel="preconnect" href="https://ae-pic-a1.aliexpress-media.com" crossOrigin="anonymous"/>
 <link rel="dns-prefetch" href="https://ae-pic-a1.aliexpress-media.com"/>
 </head><body><StoreProvider><Header/><main className="mx-auto max-w-7xl px-3 sm:px-6 pb-24 md:pb-10">{children}</main>
 <footer className="border-t bg-white"><div className="mx-auto max-w-7xl px-6 py-10 grid gap-6 sm:grid-cols-4 text-sm text-zinc-600">
 <div><p className="text-lg font-extrabold grad-text">Museshop</p><p>Quality products, honest prices, delivered to your door.</p></div>
 <div><p className="font-bold text-zinc-900">Shop</p><Link className="block" href="/">Home</Link><Link className="block" href="/track">Track order</Link><Link className="block" href="/wishlist">Wishlist</Link></div>
 <div><p className="font-bold text-zinc-900">Support</p><Link className="block" href="/contact">Contact us</Link><Link className="block" href="/refund-policy">Refund Policy</Link><Link className="block" href="/shipping-policy">Shipping Policy</Link></div>
 <div><p className="font-bold text-zinc-900">Legal</p><Link className="block" href="/terms">Terms of Service</Link><Link className="block" href="/privacy-policy">Privacy Policy</Link><p className="mt-2">Secure prepaid payment</p></div></div></footer><BottomNav/><Chrome/></StoreProvider></body></html>;
}
