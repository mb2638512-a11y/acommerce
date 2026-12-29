import { NextResponse } from "next/server";
import { createOrder, publicOrder } from "@/lib/createOrder";
import { createTwoCheckoutLink } from "@/lib/twocheckout";

// 2Checkout (Verifone) hosted checkout: order pehle D1 pending, phir signed
// ConvertPlus buy link. Payment confirm sirf signed IPN par hota hai.
export async function POST(req: Request) {
  let b: any; try { b = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  const { order, error, status } = await createOrder(b, "twocheckout");
  if (!order) return NextResponse.json({ error }, { status: status || 400 });
  const origin = new URL(req.url).origin;
  const link = createTwoCheckoutLink(order, origin);
  if (!link.url)
    return NextResponse.json(
      { error: link.error || "Card payment could not start", order: publicOrder(order) },
      { status: 502 });
  return NextResponse.json({ url: link.url, order: publicOrder(order) });
}
