import { NextResponse } from "next/server";
import { publicProduct } from "@/lib/db";
import { scanFreeDelivery } from "@/lib/free-delivery";
import { countryFromRequest } from "@/lib/countries";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { localeMeta } from "@/lib/feeds";

// Sirf asal free shipping products (is mulk ke liye freight 0 verify).
// Scan bounded hai; scanned/nextOffset saaf jata hai taake page sach
// bata sake ke abhi scan ho raha hai ya sab check ho gaya.
export async function GET(req: Request) {
  if (!rateLimit(`freedelivery:${clientIp(req)}`, 60, 60_000))
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const u = new URL(req.url);
  const country = countryFromRequest(req);
  const result = await scanFreeDelivery({
    q: (u.searchParams.get("q") || "").slice(0, 200),
    category: (u.searchParams.get("category") || "").slice(0, 120),
    sort: (u.searchParams.get("sort") || "featured").slice(0, 20),
    limit: Number(u.searchParams.get("limit") || 20) || 20,
    offset: Number(u.searchParams.get("offset") || 0) || 0,
    country,
  });
  const slim = (p: any) => {
    const { description, stock, sku, active, ...rest } = publicProduct(p) as any;
    return rest;
  };
  return NextResponse.json({
    products: result.products.map(slim),
    scanned: result.scanned, verifiedFree: result.verifiedFree,
    nextOffset: result.nextOffset, hasMore: result.hasMore,
    scanning: result.scanning, country,
    locale: await localeMeta(country),
  }, { headers: { "Cache-Control": "no-store" } });
}
