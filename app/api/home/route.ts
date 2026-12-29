import { NextResponse } from "next/server";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { d1CachedJson } from "@/lib/d1-cache";
import { produceHome } from "@/lib/feeds";
import { countryFromRequest } from "@/lib/countries";

// Homepage sections ek API se: flash sale (asal discount wale), banners
// (asal categories + asal product image/discount), categories, vouchers.
// D1 shared cache-first — purana jawab foran, fresh peeche refresh,
// cron popular feeds pehle se warm rakhta hai.
export async function GET(req:Request){
  if(!rateLimit(`home:${clientIp(req)}`,120,60_000))
    return NextResponse.json({error:"Too many requests"},{status:429});
  return d1CachedJson(req,()=>produceHome(countryFromRequest(req)));
}
