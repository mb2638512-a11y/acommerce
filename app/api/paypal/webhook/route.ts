import { NextResponse } from "next/server";
import { verifyPayPalWebhook } from "@/lib/paypal";
import { confirmPaidOrder } from "@/lib/payments";

// PayPal webhook: signature PayPal API se verify, PAYMENT.CAPTURE.COMPLETED
// par idempotent confirm (capture route pehle kar chuka ho to dobara nahi).
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = await req.text();
  let event: any; try { event = JSON.parse(raw); }
  catch { return NextResponse.json({ error: "Invalid payload" }, { status: 400 }); }
  if (!(await verifyPayPalWebhook(req.headers, event)))
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  if (event?.event_type !== "PAYMENT.CAPTURE.COMPLETED")
    return NextResponse.json({ received: true });
  const cap = event.resource || {};
  const orderId = String(cap.custom_id || "").slice(0, 40);
  const value = parseFloat(cap.amount?.value || "");
  const paidCents = cap.amount?.currency_code === "USD" && Number.isFinite(value)
    ? Math.round(value * 100) : null;
  const done = await confirmPaidOrder(orderId, paidCents, "PayPal");
  return NextResponse.json({ received: true, ok: done.ok, note: done.note || null });
}
