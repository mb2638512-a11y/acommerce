import { NextResponse } from "next/server";
import { createOrder, publicOrder } from "@/lib/createOrder";
import { createPayPalOrder } from "@/lib/paypal";

// PayPal checkout: order pehle D1 pending, phir PayPal approval URL.
// Payment confirm capture/webhook par hota hai.
export async function POST(req: Request) {
  let b: any; try { b = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  const { order, error, status } = await createOrder(b, "paypal");
  if (!order) return NextResponse.json({ error }, { status: status || 400 });
  const origin = new URL(req.url).origin;
  const pp = await createPayPalOrder(order, origin);
  if (!pp.url)
    return NextResponse.json(
      { error: pp.error || "PayPal payment could not start", order: publicOrder(order) },
      { status: 502 });
  return NextResponse.json({ url: pp.url, order: publicOrder(order) });
}
