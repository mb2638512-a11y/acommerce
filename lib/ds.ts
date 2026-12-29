import { aliCall } from "./catalog";
import type { Order } from "./db";
import { updateOrder } from "./orders";

// Supplier (dropshipping) delivery/order/tracking helpers — server only.
// Public frontend par supplier/API ka naam kabhi nahi jata; customer ko sirf
// delivery estimate (din) dikhta hai, freight cost sirf admin/internal hai.

export type FreightOption = {
  service: string; minDays: number | null; maxDays: number | null;
  freightCents: number | null; // internal/admin only — customer se delivery charge nahi
};

const num = (v: any) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return Number.isFinite(n) ? n : null; };
function deepFind(v: any, pred: (x: any) => boolean, out: any[] = []): any[] {
  if (!v || typeof v !== "object") return out;
  if (Array.isArray(v)) { v.forEach(x => deepFind(x, pred, out)); return out; }
  if (pred(v)) out.push(v);
  Object.values(v).forEach(x => deepFind(x, pred, out));
  return out;
}
const errOf = (r: any) => r?.data?.error_response
  ? `${r.data.error_response.code || "error"}: ${r.data.error_response.msg || ""}`.trim() : null;

// aliexpress.ds.freight.query — TODO: exact request shape live token ke saath
// verify karna hai (queryDeliveryReq JSON). Response defensive parse hai taake
// field naam thode alag hon to bhi estimate mil jaye; fail ho to null (UI
// UI koi andaza number nahi dikhata, sirf confirmed-after-order).
export async function freightQuote(productId: string, quantity: number,
  shipToCountry: string, skuId?: string): Promise<{ options: FreightOption[]; error?: string }> {
  const pid = String(productId).replace(/[^0-9]/g, "");
  if (!pid) return { options: [], error: "Invalid product" };
  const country = /^[A-Z]{2}$/.test(shipToCountry) ? shipToCountry : "PK";
  const r = await aliCall("aliexpress.ds.freight.query", {
    queryDeliveryReq: JSON.stringify({
      productId: pid, quantity: Math.min(99, Math.max(1, quantity || 1)),
      shipToCountry: country, language: "en_US", locale: "en_US", currency: "USD",
      ...(skuId ? { selectedSkuId: skuId } : {}),
    }),
  });
  if (!r) return { options: [], error: "Supplier keys not saved" };
  const err = errOf(r); if (err) return { options: [], error: err };
  const rows = deepFind(r.data, (x: any) =>
    x.min_delivery_days != null || x.minDeliveryDays != null ||
    x.max_delivery_days != null || x.maxDeliveryDays != null ||
    x.delivery_days != null || x.deliveryDays != null ||
    x.estimated_delivery_days != null || x.delivery_time != null ||
    x.shipping_fee != null || x.freight_fee != null ||
    x.free_shipping != null || x.is_free_shipping != null);
  const days = (v: any) => { const m = String(v ?? "").match(/\d+/g);
    return m?.length ? Number(m[m.length - 1]) : null; };
  const options = rows.map((x: any) => ({
    service: String(x.company || x.service_name || x.logistics_service_name || x.code || "Standard delivery"),
    minDays: num(x.min_delivery_days ?? x.minDeliveryDays),
    maxDays: num(x.max_delivery_days ?? x.maxDeliveryDays) ??
      days(x.delivery_days ?? x.deliveryDays ?? x.estimated_delivery_days ?? x.delivery_time),
    freightCents: (() => {
      if (x.free_shipping === true || x.is_free_shipping === true ||
          x.freeShipping === true) return 0;
      const raw = x.shipping_fee ?? x.freight_fee ?? x.freight_amount ??
        x.shipping_amount ?? x.logistics_fee ?? x.delivery_fee ??
        x.shipping_fee_format ?? x.price;
      if (typeof raw === "string" && /free/i.test(raw)) return 0;
      const f = num(raw);
      return f == null ? null : Math.round(f * 100); })(),
  })).filter((o: FreightOption) => o.minDays != null || o.maxDays != null || o.freightCents != null);
  return { options };
}

// aliexpress.ds.order.create — admin manual click ya Stripe payment confirm
// hone par auto call hota hai (placeSupplierOrder neeche shared hai).
// Supplier ko pay Stripe se NAHI hota: ds_extend_request/try_to_pay bheja hi
// nahi jata, order supplier account mein unpaid banta hai jab tak AliExpress
// Auto-pay (PayPal) on na ho — admin mein "supplier unpaid" saaf dikhta hai.
// TODO: logistics_address ke province/zip/phone_country live test order par
// verify karne hain; missing hon to city/empty fallback + safe error.
export async function createSupplierOrder(order: Order):
  Promise<{ supplierOrderId?: string; error?: string }> {
  if (!order.items.length) return { error: "Order has no items" };
  const logistics_address: Record<string, string> = {
    address: order.address, city: order.city || "", country: order.country || "PK",
    full_name: order.name, mobile_no: order.phone,
    province: order.city || "", zip: "",
  };
  const product_items = order.items.map(i => ({
    product_id: String(i.externalId || i.id).replace(/[^0-9]/g, ""),
    product_count: i.qty,
    sku_attr: i.skuAttr || "",
    logistics_service_name: "AliExpress Standard Shipping",
    order_memo: `Museshop order ${order.id}`,
  }));
  if (product_items.some(i => !i.product_id))
    return { error: "An item is missing its supplier product id" };
  const r = await aliCall("aliexpress.ds.order.create", {
    logistics_address: JSON.stringify(logistics_address),
    product_items: JSON.stringify(product_items),
  });
  if (!r) return { error: "Supplier keys not saved" };
  const err = errOf(r); if (err) return { error: err };
  const ids = deepFind(r.data, (x: any) => x.order_id != null || x.orderId != null)
    .map((x: any) => String(x.order_id ?? x.orderId)).filter(Boolean);
  const result = r.data?.aliexpress_ds_order_create_response?.result;
  if (!ids.length)
    return { error: String(result?.error_msg || result?.msg || "Supplier did not return an order id") };
  return { supplierOrderId: ids[0] };
}

// aliexpress.ds.order.tracking.get — ae_order_id + language (docs verified).
export async function supplierTracking(supplierOrderId: string):
  Promise<{ trackingNumber?: string; carrier?: string; status?: string; error?: string }> {
  const r = await aliCall("aliexpress.ds.order.tracking.get", {
    ae_order_id: String(supplierOrderId).replace(/[^0-9]/g, ""), language: "en_US",
  });
  if (!r) return { error: "Supplier keys not saved" };
  const err = errOf(r); if (err) return { error: err };
  const pkgs = deepFind(r.data, (x: any) => x.mail_no != null || x.carrier_name != null);
  const pkg = pkgs[0];
  if (!pkg) return { error: "Tracking not available yet" };
  const nodes = deepFind(pkg, (x: any) => x.tracking_name != null)
    .sort((a: any, b: any) => (b.time_stamp || 0) - (a.time_stamp || 0));
  return {
    trackingNumber: pkg.mail_no ? String(pkg.mail_no) : undefined,
    carrier: pkg.carrier_name ? String(pkg.carrier_name) : undefined,
    status: nodes[0]?.tracking_name ? String(nodes[0].tracking_name) : undefined,
  };
}

// Shared supplier-order placement: admin manual + Stripe webhook auto dono
// yahi use karte hain. Idempotent: supplierOrderId pehle se ho to dobara nahi.
// Fail ho to order confirmed hi rehta hai + adminNote; refund auto kabhi nahi.
export async function placeSupplierOrder(order: Order):
  Promise<{ supplierOrderId?: string; error?: string; already?: boolean }> {
  if (order.supplierOrderId)
    return { supplierOrderId: order.supplierOrderId, already: true };
  const r = await createSupplierOrder(order);
  if (!r.supplierOrderId) {
    await updateOrder(order.id, {
      adminNote: `Supplier order failed: ${r.error || "unknown error"}`.slice(0, 300),
    });
    return { error: r.error || "Supplier order failed" };
  }
  await updateOrder(order.id, {
    supplierOrderId: r.supplierOrderId, status: "processing", adminNote: undefined,
  });
  return { supplierOrderId: r.supplierOrderId };
}
