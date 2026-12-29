import { getOrder, updateOrder } from "./orders";
import { placeSupplierOrder } from "./ds";
import { getSettings } from "./settings";

// Shared payment confirmation: PayPal / 2Checkout / Stripe sab payment
// confirm par yahi chalate hain — amount verify, order confirmed + paid_at,
// phir supplier order auto place (placeSupplierOrder idempotent hai).
// Supplier ko pay in gateways se nahi hota; supplier order unpaid banta hai
// jab tak AliExpress Auto-pay (PayPal) on na ho. Refund auto kabhi nahi.
export async function confirmPaidOrder(
  orderId: string, paidCents: number | null, source: string,
): Promise<{ ok: boolean; note?: string; supplierOrderId?: string; supplierError?: string }> {
  const order = orderId ? await getOrder(orderId) : null;
  if (!order) return { ok: false, note: "order not found" };
  if (paidCents != null && paidCents !== order.totalCents) {
    await updateOrder(order.id, {
      adminNote: `${source} amount mismatch: paid ${paidCents}, order ${order.totalCents}`,
    });
    return { ok: false, note: "amount mismatch" };
  }
  if (!order.paidAt) {
    const paidAt = new Date().toISOString();
    await updateOrder(order.id, {
      status: order.status === "pending" ? "confirmed" : order.status,
      paidAt,
    });
    order.paidAt = paidAt;
    if (order.status === "pending") order.status = "confirmed";
  }
  // Automation setting: auto-place off ho to order confirmed rehta hai,
  // admin dashboard se manual place hoga.
  const settings = await getSettings().catch(() => null);
  if (settings && !settings.autoPlaceSupplierOrder)
    return { ok: true, note: "auto-place off in automation settings" };
  const placed = await placeSupplierOrder(order);
  return {
    ok: true,
    supplierOrderId: placed.supplierOrderId,
    supplierError: placed.error,
  };
}

// Checkout par konsa method available hai (sirf boolean, secret kabhi nahi).
export function paymentMethods() {
  return {
    paypal: Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_SECRET),
    twocheckout: Boolean(process.env.TWOCHECKOUT_MERCHANT_CODE &&
      (process.env.TWOCHECKOUT_SECRET_WORD || process.env.TWOCHECKOUT_SECRET_KEY)),
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    bank: true,
  };
}
