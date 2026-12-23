"use client"; import { motion } from "motion/react";
export function BarChart({title,data}:{title:string;data:{label:string;value:number}[]}){
 const max=Math.max(1,...data.map(d=>d.value));
 return <div className="bg-white rounded-3xl border p-5"><h3 className="font-black">{title}</h3>
 {data.length===0?<p className="text-sm text-zinc-500 mt-3">No data yet — orders/sync ke baad chart bhar jayega.</p>:
 <div className="mt-4 space-y-2.5">{data.map((d,i)=><div key={d.label} className="grid grid-cols-[110px_1fr_44px] items-center gap-2 text-xs">
  <span className="truncate font-semibold capitalize">{d.label}</span>
  <div className="h-4 rounded-full bg-violet-50 overflow-hidden"><motion.div initial={{width:0}} animate={{width:`${(d.value/max)*100}%`}} transition={{delay:i*0.05,duration:.5}} className="h-full grad rounded-full"/></div>
  <b className="text-right">{d.value}</b></div>)}</div>}</div>;
}
export function StatusPill({status}:{status:string}){
 const map:any={online:"bg-emerald-100 text-emerald-700","key-saved":"bg-violet-100 text-violet-700","not-connected":"bg-zinc-100 text-zinc-500","deploy-ready":"bg-amber-100 text-amber-700"};
 const label:any={online:"● Online","key-saved":"🔑 Key saved","not-connected":"○ Not connected","deploy-ready":"◐ Deploy ready"};
 return <span className={`text-[11px] font-bold rounded-full px-2.5 py-1 ${map[status]||map.online}`}>{label[status]||status}</span>;
}
