import { NextResponse } from "next/server";
import { countryInfo, isSupportedCountry } from "@/lib/countries";
import { localeMeta } from "@/lib/feeds";

// Mulk pehchan + currency/rate. ?country= ho to wahi, warna Cloudflare ka
// cf-ipcountry (visitor ka asal mulk), warna Pakistan. Supported list se
// bahar ka mulk ho to default — fake delivery waada nahi.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const asked = u.searchParams.get("country");
  const detected = req.headers.get("cf-ipcountry") || "";
  const code = isSupportedCountry(asked)
    ? String(asked).toUpperCase()
    : isSupportedCountry(detected)
      ? detected.toUpperCase()
      : "PK";
  const meta = await localeMeta(code);
  return NextResponse.json(
    { ...meta, locale: countryInfo(code).locale, detected: !asked },
    { headers: { "Cache-Control": "no-store" } },
  );
}
