import { NextResponse } from "next/server";
import { quoteItems } from "@/lib/createOrder";
import { isSupportedCountry, countryInfo } from "@/lib/countries";
import { rateLimit, clientIp } from "@/lib/ratelimit";

// Checkout se pehle asal delivery fee check: har item ki fee usi
// product+mulk+qty par real-time verify, qeemat usi hisaab se.
// Customer ko delivery charge alag nahi lagta (qeemat mein shamil),
// lekin qeemat cart se bara farq badle to adjustment saaf jata hai.
// Asal fee ki raqam public nahi jati — sirf free hai ya included.
export async function POST(req: Request) {
  if (!rateLimit(`quote:${clientIp(req)}`, 60, 60_000))
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  let b: any; try { b = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  const rawCountry = String(b?.country || "PK").toUpperCase().slice(0, 2);
  const country = isSupportedCountry(rawCountry) ? rawCountry : "PK";
  const rawItems = Array.isArray(b?.items) ? b.items.slice(0, 50) : [];
  if (!rawItems.length)
    return NextResponse.json({ error: "Your cart is empty" }, { status: 400 });
  const { items, unverified } = await quoteItems(rawItems, country);
  if (!items.length)
    return NextResponse.json({ error: "No valid products" }, { status: 400 });
  const subtotalCents = items.reduce((s, i) => s + i.priceCents * i.qty, 0);
  const deliveryFeeCents = items.reduce((s, i) => s + i.deliveryFeeCents, 0);
  const totalCents = subtotalCents + deliveryFeeCents;
  const cartTotalCents = items.reduce(
    (s, i) => s + (i.cartPriceCents || i.priceCents) * i.qty, 0);
  return NextResponse.json({
    country, countryName: countryInfo(country).name,
    totalCents, subtotalCents, deliveryFeeCents,
    deliveryFeeEstimated: unverified > 0, cartTotalCents,
    // Bara farq = kam az kam $0.50 ya 2% — tab checkout par saaf notice.
    priceChanged: Math.abs(subtotalCents - cartTotalCents) >= 50 ||
      (cartTotalCents > 0 &&
        Math.abs(subtotalCents - cartTotalCents) / cartTotalCents >= 0.02),
    unverified,
    items: items.map(i => ({ id: i.id, skuId: i.skuId||null, name: i.name, qty: i.qty,
      priceCents: i.priceCents, cartPriceCents: i.cartPriceCents,
      freeDelivery: i.freeDelivery, deliveryFeeCents: i.deliveryFeeCents,
      deliveryFeeEstimated: i.deliveryFeeEstimated,
      deliveryVerified: !i.freightEstimated })),
  }, { headers: { "Cache-Control": "no-store" } });
}
