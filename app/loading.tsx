export default function Loading(){
 return <div className="mt-4" aria-label="Loading">
  <div className="h-11 rounded-full bg-zinc-100 animate-pulse"/>
  <div className="mt-4 columns-2 md:columns-3 xl:columns-4 gap-3 sm:gap-5">
   {Array.from({length:8}).map((_,i)=>
    <div key={i} className="bg-white rounded-2xl border border-violet-50 overflow-hidden animate-pulse break-inside-avoid mb-3">
     <div className="aspect-square bg-zinc-100"/>
     <div className="p-3 space-y-2"><div className="h-3 w-full bg-zinc-100 rounded"/>
     <div className="h-3 w-2/3 bg-zinc-100 rounded"/><div className="h-8 w-full bg-zinc-100 rounded-full"/></div>
    </div>)}
  </div></div>;
}
