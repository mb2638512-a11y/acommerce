"use client"; import Link from "next/link";

// Museshop premium logo — ek hi mark har jagah: header, footer, install
// banner. Favicon/PWA icon (public/icon.svg) bhi yahi mark hai.
export function LogoMark({size=34}:{size?:number}){
 return <svg width={size} height={size} viewBox="0 0 64 64" role="img"
  aria-label="Museshop" className="shrink-0 drop-shadow-sm">
  <defs>
   <linearGradient id="ms-logo-g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stopColor="#7c3aed"/>
    <stop offset=".55" stopColor="#db2777"/>
    <stop offset="1" stopColor="#f59e0b"/>
   </linearGradient>
  </defs>
  <rect width="64" height="64" rx="16" fill="url(#ms-logo-g)"/>
  <rect width="64" height="64" rx="16" fill="white" opacity=".08"/>
  <path d="M14 46V20l10 12 8-9 8 9 10-12v26" fill="none" stroke="#fff"
   strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round"/>
  <circle cx="50" cy="14" r="3.2" fill="#fff"/>
 </svg>;
}
export function Logo({size=34,textClass="text-xl"}:{size?:number;textClass?:string}){
 return <Link href="/" aria-label="Museshop home"
  className="inline-flex items-center gap-2 min-w-0 shrink-0">
  <LogoMark size={size}/>
  <span className={`${textClass} font-black tracking-tight leading-none`}>
   <span className="grad-text">Muse</span>shop</span>
 </Link>;
}
