import { NextResponse } from "next/server";
import { verifyStripeSignature } from "@/lib/stripe";
import { getOrder, updateOrder } from "@/lib/orders";
import { placeSupplierOrder } from "@/lib/ds";

// Stripe webhook: signature verify -> checkout.session.completed par order
// confirmed + paid, phir supplier order auto place (shared placeSupplierOrder).
// Supplier ko pay Stripe se nahi hota: supplier order unpaid banta hai jab tak
// AliExpress Auto-pay (PayPal) on na ho. Fail par confirmed + adminNote,
// refund auto kabhi nahi. Idempotent: Stripe retries par dobara place nahi.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || "";
  const raw = await req.text();
  const sig = req.headers.get("stripe-signature") || "";
  if (!secret || !verifyStripeSignature(raw, sig, secret))
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  let event: any; try { event = JSON.parse(raw); }
  catch { return NextResponse.json({ error: "Invalid payload" }, { status: 400 }); }

  if (event?.type !== "checkout.session.completed")
    return NextResponse.json({ received: true });

  const session = event.data?.object || {};
  const orderId = String(session.metadata?.order_id ||
    session.client_reference_id || "").slice(0, 40);
  const order = orderId ? await getOrder(orderId) : null;
  if (!order) return NextResponse.json({ received: true, note: "order not found" });
  if (session.payment_status !== "paid")
    return NextResponse.json({ received: true, note: "not paid" });
  if (Number(session.amount_total) !== order.totalCents) {
    await updateOrder(order.id, {
      adminNote: `Stripe amount mismatch: paid ${session.amount_total}, order ${order.totalCents}`,
    });
    return NextResponse.json({ received: true, note: "amount mismatch" });
  }

  if (!order.paidAt) {
    await updateOrder(order.id, {
      status: order.status === "pending" ? "confirmed" : order.status,
      paidAt: new Date().toISOString(),
    });
    order.paidAt = new Date().toISOString();
    if (order.status === "pending") order.status = "confirmed";
  }
  // Auto supplier order (already placed ho to placeSupplierOrder skip karta hai).
  const placed = await placeSupplierOrder(order);
  return NextResponse.json({
    received: true, order: order.id,
    supplierOrderId: placed.supplierOrderId || null,
    supplierError: placed.error || null,
  });
}
