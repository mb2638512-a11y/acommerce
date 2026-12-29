import Link from "next/link";
export function PolicyPage({title,intro,sections}:{title:string;intro:string;sections:{h:string;p:string[]}[]}){
 return <div className="mt-6 max-w-3xl mx-auto bg-white rounded-3xl border p-6 sm:p-8">
  <h1 className="text-2xl font-black">{title}</h1>
  <p className="mt-3 text-sm text-zinc-600">{intro}</p>
  {sections.map(s=><section key={s.h} className="mt-6"><h2 className="font-bold text-zinc-900">{s.h}</h2>
   {s.p.map((t,i)=><p key={i} className="mt-2 text-sm text-zinc-600 leading-relaxed">{t}</p>)}</section>)}
  <p className="mt-8 text-sm text-zinc-600">Questions about an order? See our <Link className="text-violet-700 underline" href="/contact">Contact page</Link> or check your order on the <Link className="text-violet-700 underline" href="/track">Track order page</Link>.</p>
 </div>;
}
