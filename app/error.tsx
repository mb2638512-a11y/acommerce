"use client"; import { Button } from "@/components/ui/button";
export default function Error({reset}:{reset:()=>void}){ return <div className="py-20 text-center"><h1 className="text-xl font-black">Something went wrong</h1><p className="text-zinc-500 mt-2">Museshop is still here — try again.</p><Button className="mt-4" onClick={reset}>Reload</Button></div>; }
