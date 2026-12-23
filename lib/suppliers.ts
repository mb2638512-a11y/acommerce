import crypto from "crypto"; import { readKeys } from "./db";
// Sirf AliExpress. Keys Boss Admin/Cloudflare secrets mein paste karta hai.
export const SUPPLIERS = ["aliexpress"] as const;
export type Supplier = typeof SUPPLIERS[number];
export async function testSupplier(s:Supplier){
  const k = readKeys()[s] || {};
  if(!k.appKey||!k.appSecret) return {supplier:s,connected:false,error:"App Key/Secret not saved"};
  const params:Record<string,string>={method:"aliexpress.affiliate.hotproduct.query",app_key:k.appKey,timestamp:new Date().toISOString().slice(0,19).replace("T"," "),format:"json",v:"2.0",sign_method:"md5",page_no:"1",page_size:"1",target_currency:"USD",target_language:"EN",ship_to_country:"PK",...(k.trackingId?{tracking_id:k.trackingId}:{}),...(k.accessToken?{session:k.accessToken}:{})};
  const base=Object.keys(params).sort().map(x=>x+params[x]).join("");
  params.sign=crypto.createHash("md5").update(k.appSecret+base+k.appSecret).digest("hex").toUpperCase();
  try{
    const r=await fetch("https://api-sg.aliexpress.com/sync?"+new URLSearchParams(params),{signal:AbortSignal.timeout(15_000)});
    const d:any=await r.json().catch(()=>null);
    const err=d?.error_response;
    const total=d?.aliexpress_affiliate_hotproduct_query_response?.resp_result?.result?.total_record_count;
    return {supplier:s,connected:!err,status:r.status,detail:err?`${err.code}: ${err.msg}`:`AliExpress connected${total!=null?` — total ${total} products`:""}`};
  }catch{ return {supplier:s,connected:false,error:"AliExpress unreachable"}; }
}
export async function searchSupplier(_s:Supplier,_q:string){ return []; }
