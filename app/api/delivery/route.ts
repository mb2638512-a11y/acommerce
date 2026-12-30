import { NextResponse } from "next/server";
import { freightQuote } from "@/lib/ds";
import { getLiveProduct } from "@/lib/catalog";
import { countryInfo, isSupportedCountry } from "@/lib/countries";
import { getFreight, saveFreight } from "@/lib/freight-cache";

// Public delivery estimate: sirf din (days) jate hain — freight cost kabhi
// public nahi (customer se delivery charge nahi lena, cost internal hai).
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = (u.searchParams.get("id") || "").replace(/[^0-9]/g, "").slice(0, 30);
  const qty = Math.min(99, Math.max(1, Number(u.searchParams.get("qty")) || 1));
  const rawCountry = (u.searchParams.get("country") || "PK").toUpperCase().slice(0, 2);
  const country = isSupportedCountry(rawCountry) ? rawCountry : "PK";
  // Cart: items=id:qty,id:qty — combined estimate sirf tab jab HAR item ka
  // asal supplier data aaye, warna estimate null (UI andaza nahi dikhata).
  const itemsParam = u.searchParams.get("items") || "";
  const items = itemsParam
    ? itemsParam.split(",").slice(0, 20).map(part => {
        const [pid, q] = part.split(":");
        return { id: (pid || "").replace(/[^0-9]/g, "").slice(0, 30),
          qty: Math.min(99, Math.max(1, Number(q) || 1)) };
      }).filter(i => i.id)
    : id ? [{ id, qty }] : [];
  if (!items.length) return NextResponse.json({ error: "Missing product" }, { status: 400 });
  const wantDebug = u.searchParams.get("debug") === "1";
  const perItem = await Promise.all(items.map(async i => {
    // Pehle asal freight cache (product+mulk), phir real-time query.
    const cached = await getFreight(i.id, country).catch(() => null);
    if (cached) return { minDays: cached.minDays, maxDays: cached.maxDays,
      freightCents: cached.freightCents,
      debug: { source: "cache", optionCount: 1, pricedCount: 1 } };
    const { options, error, debug } = await freightQuote(i.id, i.qty, country);
    const priced = options.filter(o => o.freightCents != null)
      .sort((a, b) => (a.freightCents ?? 0) - (b.freightCents ?? 0));
    if (priced.length) await saveFreight({ productId: i.id, country,
      freightCents: priced[0].freightCents!, service: priced[0].service,
      minDays: priced[0].minDays, maxDays: priced[0].maxDays,
      source: "freight-query", checkedAt: Date.now() }).catch(() => {});
    const best = options.sort((a, b) => (a.minDays ?? a.maxDays ?? 999) - (b.minDays ?? b.maxDays ?? 999))[0];
    if (best) return { ...best,
      freightCents: priced.length ? priced[0].freightCents : null,
      debug: { ...debug, error } };
    // Freight API jawab na de to product detail ka asal deliveryDays
    // (supplier logistics data) — andaza phir bhi nahi, data na ho to null.
    const { product } = await getLiveProduct(i.id, country).catch(() => ({ product: null }));
    const d = (product as any)?.deliveryDays;
    return d ? { minDays: d, maxDays: d, debug: { ...debug, error, source: "detail" } }
      : { debug: { ...debug, error } };
  }));
  const estimate = perItem.every(o => o && (o.minDays != null || o.maxDays != null))
    ? { minDays: Math.max(...perItem.map(o => o!.minDays ?? o!.maxDays!)),
        maxDays: Math.max(...perItem.map(o => o!.maxDays ?? o!.minDays!)) }
    : null;
  return NextResponse.json({
    estimate,
    // Sach: customer se delivery charge 0 hai (hamari policy, qeemat mein
    // shamil). Supplier freight cost internal hai, customer par nahi.
    // Delivery fee user order ke sath deta hai (Boss): asal supplier
    // freight, har item ka jod. Kisi item ki fee na mile to null —
    // UI estimate label dikhata hai, jhooti free kabhi nahi.
    deliveryChargeCents: perItem.every(o => (o as any)?.freightCents != null)
      ? perItem.reduce((s, o) => s + ((o as any).freightCents || 0), 0) : null,
    // Free delivery tag sirf tab jab har item ka asal freight 0 verify ho.
    freeDelivery: perItem.every(o => (o as any)?.freightCents === 0),
    country, countryName: countryInfo(country).name,
    // ?debug=1: supplier ne asal mein kya jawab diya (error/counts,
    // secret/fee kabhi nahi) — live check ke liye fee aa rahi hai ya nahi.
    ...(wantDebug ? { debug: perItem.map((o, idx) => ({
      id: items[idx].id, country,
      freightVerified: (o as any)?.freightCents != null,
      ...((o as any)?.debug || { source: "none" }),
    })) } : {}),
  }, { headers: { "Cache-Control": "no-store" } });
}
