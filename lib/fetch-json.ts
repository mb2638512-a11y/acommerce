// Slow net par loading kabhi atke nahi: lamba timeout, khud auto-retry
// backoff ke sath. User ko "Try again" dabana na pade — error sirf tab
// jab saari koshishein asal mein fail ho jayen.
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function waitOnline(){
 if(typeof navigator==="undefined"||navigator.onLine) return;
 await new Promise<void>(res=>{
  const done=()=>{ window.removeEventListener("online",done); res(); };
  window.addEventListener("online",done);
  setTimeout(done,15_000); // offline atka na rahe, phir bhi koshish ho
 });
}
export async function fetchJsonRetry(url:string,
 opts:{attempts?:number;timeoutMs?:number}={}):Promise<any>{
 const attempts=opts.attempts??5;
 const timeoutMs=opts.timeoutMs??20_000; // slow net ke liye lamba
 let lastErr:any=null;
 for(let i=0;i<attempts;i++){
  await waitOnline();
  const ac=new AbortController();
  const kill=setTimeout(()=>ac.abort(),timeoutMs+i*5_000);
  try{
   const r=await fetch(url,{signal:ac.signal});
   if(!r.ok) throw new Error("load "+r.status);
   return await r.json();
  }catch(e){ lastErr=e; }
  finally{ clearTimeout(kill); }
  if(i<attempts-1) await sleep(Math.min(8_000,800*2**i)); // 0.8s,1.6s,3.2s,6.4s
 }
 throw lastErr||new Error("load");
}
