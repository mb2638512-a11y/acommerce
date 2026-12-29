"use client"; import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

// Har andar wale page ka ek jaisa header: back button (history ho to wapas,
// warna home), title, optional right side action.
export function PageHead({title,sub,right}:{title:string;sub?:string;right?:React.ReactNode}){
 const router=useRouter();
 return <div className="mt-4 flex items-start gap-3">
  <button aria-label="Back"
   onClick={()=>{ if(window.history.length>1) router.back(); else router.push("/"); }}
   className="h-10 w-10 shrink-0 grid place-items-center rounded-full bg-white border border-violet-100 shadow-sm">
   <ArrowLeft size={18}/></button>
  <div className="flex-1 min-w-0">
   <h1 className="text-xl sm:text-2xl font-black leading-tight">{title}</h1>
   {sub&&<p className="text-sm text-zinc-500 mt-0.5">{sub}</p>}
  </div>
  {right}
 </div>;
}
