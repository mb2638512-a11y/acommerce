import { NextResponse } from "next/server";
import { freightQuote } from "@/lib/ds";
import { getLiveProduct } from "@/lib/catalog";

// Public delivery estimate: sirf din (days) jate hain — freight cost kabhi
// public nahi (customer se delivery charge nahi lena, cost internal hai).
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = (u.searchParams.get("id") || "").replace(/[^0-9]/g, "").slice(0, 30);
  const qty = Math.min(99, Math.max(1, Number(u.searchParams.get("qty")) || 1));
  const country = (u.searchParams.get("country") || "PK").toUpperCase().slice(0, 2);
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
  const perItem = await Promise.all(items.map(async i => {
    const { options } = await freightQuote(i.id, i.qty, country);
    const best = options.sort((a, b) => (a.minDays ?? a.maxDays ?? 999) - (b.minDays ?? b.maxDays ?? 999))[0];
    if (best) return best;
    // Freight API jawab na de to product detail ka asal deliveryDays
    // (supplier logistics data) — andaza phir bhi nahi, data na ho to null.
    const { product } = await getLiveProduct(i.id).catch(() => ({ product: null }));
    const d = (product as any)?.deliveryDays;
    return d ? { minDays: d, maxDays: d } : null;
  }));
  const estimate = perItem.every(o => o && (o.minDays != null || o.maxDays != null))
    ? { minDays: Math.max(...perItem.map(o => o!.minDays ?? o!.maxDays!)),
        maxDays: Math.max(...perItem.map(o => o!.maxDays ?? o!.minDays!)) }
    : null;
  return NextResponse.json({
    estimate,
    deliveryChargeCents: 0,
  }, { headers: { "Cache-Control": "no-store" } });
}
