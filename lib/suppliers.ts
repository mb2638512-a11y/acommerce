import crypto from "crypto"; import { readKeys, readDB } from "./db";
// Real supplier API clients. Keys are pasted by the owner in Admin and stored server-side only.
export const SUPPLIERS = ["printful","printify","cj","aliexpress"] as const;
export type Supplier = typeof SUPPLIERS[number];
async function j(url:string, init:RequestInit){ const r = await fetch(url, init); const t = await r.text(); let d:any; try{d=JSON.parse(t)}catch{d={raw:t.slice(0,300)}} return {status:r.status, ok:r.ok, data:d}; }
export async function testSupplier(s:Supplier){
  const k = readKeys()[s] || {};
  if (s==="printful"){ if(!k.apiKey) return {supplier:s,connected:false,error:"No API key saved"}; const r=await j("https://api.printful.com/stores",{headers:{Authorization:`Bearer ${k.apiKey}`}}); return {supplier:s,connected:r.ok,status:r.status,detail:r.ok?`${r.data?.result?.length??0} store(s)`:"Printful rejected the key"}; }
  if (s==="printify"){ if(!k.apiKey) return {supplier:s,connected:false,error:"No API key saved"}; const r=await j("https://api.printify.com/v1/shops.json",{headers:{Authorization:`Bearer ${k.apiKey}`}}); return {supplier:s,connected:r.ok,status:r.status,detail:r.ok?`${Array.isArray(r.data)?r.data.length:0} shop(s)`:"Printify rejected the key"}; }
  if (s==="cj"){ if(!k.apiKey) return {supplier:s,connected:false,error:"No API key saved"}; const r=await j("https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({apiKey:k.apiKey})}); return {supplier:s,connected:!!r.data?.data?.accessToken,status:r.status,detail:r.data?.message||""}; }
  // AliExpress Dropshipping (signed TOP API)
  if(!k.appKey||!k.appSecret) return {supplier:s,connected:false,error:"App Key/Secret not saved"};
  const params:Record<string,string>={method:"aliexpress.ds.product.get",app_key:k.appKey,timestamp:new Date().toISOString().slice(0,19).replace("T"," "),format:"json",v:"2.0",sign_method:"md5",product_id:"1005000000000000",...(k.accessToken?{session:k.accessToken}:{})};
  const base=Object.keys(params).sort().map(x=>x+params[x]).join("");
  params.sign=crypto.createHash("md5").update(k.appSecret+base+k.appSecret).digest("hex").toUpperCase();
  const r=await j("https://api-sg.aliexpress.com/sync?"+new URLSearchParams(params),{});
  const err=r.data?.error_response; return {supplier:s,connected:!err||err.code!=="InvalidAppKey",status:r.status,detail:err?`${err.code}: ${err.msg}`:"AliExpress API reachable"};
}
export async function searchSupplier(s:Supplier,q:string){
  const k=readKeys()[s]||{};
  if(s==="printful"&&k.apiKey){ const r=await j("https://api.printful.com/products",{headers:{Authorization:`Bearer ${k.apiKey}`}}); const list=(r.data?.result||[]).filter((p:any)=>p.title?.toLowerCase().includes(q.toLowerCase())).slice(0,20); return list.map((p:any)=>({supplier:s,externalId:String(p.id),name:p.title,imageUrl:p.image,priceCents:0})); }
  if(s==="printify"&&k.apiKey){ const shops=await j("https://api.printify.com/v1/shops.json",{headers:{Authorization:`Bearer ${k.apiKey}`}}); const shopId=Array.isArray(shops.data)?shops.data[0]?.id:null; if(!shopId) return []; const r=await j(`https://api.printify.com/v1/shops/${shopId}/products.json?limit=50`,{headers:{Authorization:`Bearer ${k.apiKey}`}}); return (r.data?.data||[]).filter((p:any)=>p.title?.toLowerCase().includes(q.toLowerCase())).slice(0,20).map((p:any)=>({supplier:s,externalId:p.id,name:p.title,imageUrl:p.images?.[0]?.src||"",priceCents:Math.round((p.variants?.[0]?.cost||p.variants?.[0]?.price||0)*(1+readDB().profitPercent/100))})); }
  return [];
}

// Product sync storage mein nahi hota: live catalog lib/catalog.ts APIs se
// har sync par fresh lata hai (sirf RAM cache). Yahan sirf key test/search hai.
