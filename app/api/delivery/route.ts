import { NextResponse } from "next/server";
import { freightQuote } from "@/lib/ds";

// Public delivery estimate: sirf din (days) jate hain — freight cost kabhi
// public nahi (customer se delivery charge nahi lena, cost internal hai).
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = (u.searchParams.get("id") || "").replace(/[^0-9]/g, "").slice(0, 30);
  const qty = Math.min(99, Math.max(1, Number(u.searchParams.get("qty")) || 1));
  const country = (u.searchParams.get("country") || "PK").toUpperCase().slice(0, 2);
  if (!id) return NextResponse.json({ error: "Missing product" }, { status: 400 });
  const { options } = await freightQuote(id, qty, country);
  const best = options.sort((a, b) => (a.minDays ?? 999) - (b.minDays ?? 999))[0];
  return NextResponse.json({
    estimate: best ? { minDays: best.minDays, maxDays: best.maxDays } : null,
    deliveryChargeCents: 0,
  }, { headers: { "Cache-Control": "no-store" } });
}
