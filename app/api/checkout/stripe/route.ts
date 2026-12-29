import { NextResponse } from "next/server";
import { createOrder, publicOrder } from "@/lib/createOrder";
import { createStripeCheckoutSession } from "@/lib/stripe";

// Card checkout: order pehle D1 mein pending save, phir Stripe Checkout
// Session (USD total). Payment confirm webhook par hota hai — yahan sirf
// session URL frontend ko jata hai, secret key kabhi nahi.
export async function POST(req: Request) {
  let b: any; try { b = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  const { order, error, status } = await createOrder(b, "card");
  if (!order) return NextResponse.json({ error }, { status: status || 400 });
  const origin = new URL(req.url).origin;
  const session = await createStripeCheckoutSession(order, origin);
  if (!session.url)
    return NextResponse.json(
      { error: session.error || "Card payment could not start", order: publicOrder(order) },
      { status: 502 });
  return NextResponse.json({ url: session.url, order: publicOrder(order) });
}
