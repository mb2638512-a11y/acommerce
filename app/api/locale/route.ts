import { NextResponse } from "next/server";
import { countryFromRequest, countryInfo } from "@/lib/countries";
import { localeMeta } from "@/lib/feeds";

// Mulk backend khud pehchanta hai (Cloudflare cf-ipcountry) — frontend
// ko yahan se mulk/currency/rate milta hai, user kuch select nahi karta.
export async function GET(req: Request) {
  const code = countryFromRequest(req);
  const meta = await localeMeta(code);
  return NextResponse.json(
    { ...meta, locale: countryInfo(code).locale, detected: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
