import { NextResponse } from "next/server";
import { capturePayPalOrder } from "@/lib/paypal";
import { confirmPaidOrder } from "@/lib/payments";

// PayPal se wapas aane par capture: amount + order id verify, phir order
// confirmed + supplier auto place. Capture fail ho to order pending rehta hai.
export async function POST(req: Request) {
  let b: any; try { b = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  const paypalOrderId = String(b?.paypalOrderId || "").slice(0, 64);
  const expectedOrderId = String(b?.orderId || "").slice(0, 40);
  if (!paypalOrderId)
    return NextResponse.json({ error: "Missing PayPal order" }, { status: 400 });
  const cap = await capturePayPalOrder(paypalOrderId);
  if (!cap.orderId || cap.paidCents == null)
    return NextResponse.json({ error: cap.error || "Payment not completed" }, { status: 402 });
  if (expectedOrderId && cap.orderId !== expectedOrderId)
    return NextResponse.json({ error: "Payment does not match this order" }, { status: 400 });
  const done = await confirmPaidOrder(cap.orderId, cap.paidCents, "PayPal");
  if (!done.ok)
    return NextResponse.json({ error: "Payment could not be verified", note: done.note }, { status: 400 });
  return NextResponse.json({ ok: true, order: cap.orderId });
}
