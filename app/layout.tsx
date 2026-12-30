import "./globals.css"; import Link from "next/link"; import { StoreProvider } from "@/components/store"; import { Header } from "@/components/header"; import { BottomNav } from "@/components/bottom-nav"; import { Chrome } from "@/components/chrome"; import { Logo } from "@/components/logo"; import { APP_VERSION } from "@/lib/version";
const SITE=process.env.NEXT_PUBLIC_SITE_URL||"https://museshop.pages.dev";
export const metadata={metadataBase:new URL(SITE),
 title:{default:"Museshop — Quality products, honest prices",template:"%s — Museshop"},
 description:"Shop quality products at honest prices with worldwide delivery (fee shown at checkout), secure prepaid payment and order tracking on every parcel.",
 keywords:["Museshop","online shopping","worldwide delivery","order tracking"],
 openGraph:{type:"website",siteName:"Museshop",url:SITE,
  title:"Museshop — Quality products, honest prices",
  description:"Worldwide delivery with fee shown at checkout, secure prepaid payment and order tracking on every parcel."},
 twitter:{card:"summary_large_image",title:"Museshop",description:"Quality products, honest prices, worldwide delivery."},
 icons:{icon:"/icon192.png",apple:"/icon192.png"},
 robots:{index:true,follow:true}};
export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en"><head>
 <link rel="preconnect" href="https://ae-pic-a1.aliexpress-media.com" crossOrigin="anonymous"/>
 <link rel="dns-prefetch" href="https://ae-pic-a1.aliexpress-media.com"/>
 <link rel="preload" as="fetch" crossOrigin="anonymous" href="/api/products?q=&category=&categoryId=&sort=featured&maxPrice=0&minPrice=0&minRating=0&minDiscount=0&limit=10&offset=0"/>
 <link rel="preload" as="fetch" crossOrigin="anonymous" href="/api/home"/>
 <style dangerouslySetInnerHTML={{__html:
 "html{-webkit-text-size-adjust:100%}body{margin:0;background:#faf9fc;color:#171321;font-family:ui-sans-system,system-ui,sans-serif}img{max-width:100%;height:auto;display:block}a{color:inherit;text-decoration:none}main{max-width:80rem;margin:0 auto;padding:0 .75rem 6rem}header{position:sticky;top:0;z-index:40;background:#fff}@media(min-width:640px){main{padding-left:1.5rem;padding-right:1.5rem}}"}}/>
 <script dangerouslySetInnerHTML={{__html:
  "setTimeout(function(){try{var v=getComputedStyle(document.documentElement).getPropertyValue('--ms-css');if(!v.trim()&&!sessionStorage.getItem('ms-css-retry')){sessionStorage.setItem('ms-css-retry','1');location.reload();}}catch(e){}},4000);"}}/>
 </head><body><StoreProvider><a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-[80] focus:bg-white focus:px-4 focus:py-2 focus:font-black">Skip to products</a><Header/><main id="main" className="mx-auto max-w-7xl px-3 sm:px-6 pb-24 md:pb-10">{children}</main>
 <footer className="border-t bg-white"><div className="mx-auto max-w-7xl px-6 py-10 grid gap-6 sm:grid-cols-4 text-sm text-zinc-600">
 <div><Logo size={36} textClass="text-lg"/><p>Quality products, honest prices, delivered to your door.</p><p className="mt-2 text-xs text-zinc-400">Museshop v{APP_VERSION}</p></div>
 <div><p className="font-bold text-zinc-900">Shop</p><Link className="block" href="/">Home</Link><Link className="block" href="/deals">Flash Sale & Deals</Link><Link className="block" href="/free-delivery">Free Delivery</Link><Link className="block" href="/categories">Categories</Link><Link className="block" href="/vouchers">Vouchers</Link><Link className="block" href="/cart">Cart</Link><Link className="block" href="/track">Track order</Link><Link className="block" href="/wishlist">Wishlist</Link><Link className="block" href="/recent">Recently viewed</Link><Link className="block" href="/compare">Compare</Link></div>
 <div><p className="font-bold text-zinc-900">Support</p><Link className="block" href="/contact">Contact us</Link><Link className="block" href="/refund-policy">Refund Policy</Link><Link className="block" href="/shipping-policy">Shipping Policy</Link></div>
 <div><p className="font-bold text-zinc-900">Legal</p><Link className="block" href="/terms">Terms of Service</Link><Link className="block" href="/privacy-policy">Privacy Policy</Link><p className="mt-2">Secure prepaid payment</p></div></div></footer><BottomNav/><Chrome/></StoreProvider></body></html>;
}
