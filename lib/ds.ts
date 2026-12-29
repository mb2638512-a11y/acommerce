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

// aliexpress.ds.freight.query — asal shape (docs + tested implementation
// se verify, 2026-12-30): queryDeliveryReq JSON {quantity, shipToCountry,
// productId, selectedSkuId, language:"en_US", locale:"en_US", currency}.
// selectedSkuId lazmi hai — baghair SKU ke jawab khaali/error aata hai,
// is liye SKU na mile to pehle ds.product.get se asal in-stock SKU lete
// hain. Response: aliexpress_ds_freight_query_response.result
// {success:"true"/"false", msg, delivery_options:{delivery_option_d_t_o:
// [{company, code, min_delivery_days, max_delivery_days,
//   shipping_fee_cent, shipping_fee_format, free_shipping:"true"/"false",
//   tracking:"true"/"false"}]}}.
// KHAS: shipping_fee_cent naam ke bawajood currency units mein hai
// ("172.71" = US $172.71), cents mein nahi. free_shipping string hai.
// msg DELIVERY_RATE_LIMIT_FOR_SINGLE_PRODUCT aaye to us product+mulk par
// 60s cooldown — supplier ko hammer nahi, estimate label ke sath chalega,
// free tag kabhi nahi lagega jab tak asal fee 0 verify na ho.
export type FreightDebug = {
  success?: boolean; msg?: string; optionCount: number; pricedCount: number;
  skuSent: boolean; skuResolved?: boolean; rateLimited?: boolean;
  source: "supplier" | "cooldown" | "no-keys" | "invalid";
};
const freightInflight = new Map<string, Promise<{ options: FreightOption[]; error?: string; debug: FreightDebug }>>();
const freightCooldown = new Map<string, number>();
const skuCache = new Map<string, { skuId: string; at: number }>();
const truthy = (v: any) => v === true || String(v).toLowerCase() === "true";
const asArr = (v: any) => Array.isArray(v) ? v : v && typeof v === "object" ? [v] : [];

async function resolveSkuId(pid: string, country: string): Promise<string | undefined> {
  const key = `${pid}|${country}`;
  const hit = skuCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.skuId;
  const r = await aliCall("aliexpress.ds.product.get", {
    product_id: pid, ship_to_country: country,
    target_currency: "USD", target_language: "en",
  }, 1, 8000).catch(() => null);
  if (!r || r.data?.error_response) return undefined;
  const rows = deepFind(r.data, (x: any) => x.sku_id != null || x.skuId != null)
    .filter((x: any) => /^\d+$/.test(String(x.sku_id ?? x.skuId)));
  const inStock = rows.find((x: any) =>
    Number(x.sku_available_stock ?? x.stock ?? 1) > 0) || rows[0];
  const skuId = inStock ? String(inStock.sku_id ?? inStock.skuId) : undefined;
  if (skuId) skuCache.set(key, { skuId, at: Date.now() });
  return skuId;
}

export async function freightQuote(productId: string, quantity: number,
  shipToCountry: string, skuId?: string):
  Promise<{ options: FreightOption[]; error?: string; debug: FreightDebug }> {
  const pid = String(productId).replace(/[^0-9]/g, "");
  const country = /^[A-Z]{2}$/.test(shipToCountry) ? shipToCountry : "PK";
  const qty = Math.min(99, Math.max(1, quantity || 1));
  if (!pid) return { options: [], error: "Invalid product",
    debug: { optionCount: 0, pricedCount: 0, skuSent: false, source: "invalid" } };
  const key = `${pid}|${country}|${qty}|${skuId || ""}`;
  const cool = freightCooldown.get(`${pid}|${country}`) || 0;
  if (Date.now() < cool) return { options: [],
    error: "DELIVERY_RATE_LIMIT_FOR_SINGLE_PRODUCT",
    debug: { success: false, msg: "DELIVERY_RATE_LIMIT_FOR_SINGLE_PRODUCT",
      optionCount: 0, pricedCount: 0, skuSent: !!skuId,
      rateLimited: true, source: "cooldown" } };
  const running = freightInflight.get(key);
  if (running) return running;
  const job = (async () => {
    let sku = skuId && /^\d+$/.test(String(skuId)) ? String(skuId) : undefined;
    let skuResolved = false;
    if (!sku) { sku = await resolveSkuId(pid, country); skuResolved = !!sku; }
    const numOrStr = (v: string) => Number.isSafeInteger(Number(v)) ? Number(v) : v;
    const r = await aliCall("aliexpress.ds.freight.query", {
      queryDeliveryReq: JSON.stringify({
        quantity: qty, shipToCountry: country, productId: numOrStr(pid),
        ...(sku ? { selectedSkuId: numOrStr(sku) } : {}),
        language: "en_US", locale: "en_US", currency: "USD",
      }),
    }, 1, 8000);
    const base: FreightDebug = { optionCount: 0, pricedCount: 0,
      skuSent: !!sku, skuResolved, source: "supplier" };
    if (!r) return { options: [], error: "Supplier keys not saved",
      debug: { ...base, source: "no-keys" as const } };
    const err = errOf(r);
    if (err) return { options: [], error: err,
      debug: { ...base, success: false, msg: err.slice(0, 200) } };
    const result = r.data?.aliexpress_ds_freight_query_response?.result
      || r.data?.result || r.data;
    const success = result?.success == null ? undefined : truthy(result.success);
    const msg = result?.msg ? String(result.msg).slice(0, 200) : undefined;
    if (msg === "DELIVERY_RATE_LIMIT_FOR_SINGLE_PRODUCT")
      freightCooldown.set(`${pid}|${country}`, Date.now() + 60_000);
    if (success === false) return { options: [],
      error: msg || "Supplier freight query failed",
      debug: { ...base, success, msg,
        rateLimited: msg === "DELIVERY_RATE_LIMIT_FOR_SINGLE_PRODUCT" } };
    let rows = asArr(result?.delivery_options?.delivery_option_d_t_o
      || result?.delivery_options || result?.delivery_option_d_t_o);
    if (!rows.length) rows = deepFind(r.data, (x: any) =>
      x.shipping_fee_cent != null || x.min_delivery_days != null ||
      x.free_shipping != null);
    const days = (v: any) => { const m = String(v ?? "").match(/\d+/g);
      return m?.length ? Number(m[m.length - 1]) : null; };
    const options = rows.map((x: any) => ({
      service: String(x.company || x.service_name || x.logistics_service_name ||
        x.code || "Standard delivery"),
      minDays: num(x.min_delivery_days ?? x.minDeliveryDays),
      maxDays: num(x.max_delivery_days ?? x.maxDeliveryDays) ??
        days(x.delivery_days ?? x.deliveryDays ?? x.estimated_delivery_days ?? x.delivery_time),
      freightCents: (() => {
        if (truthy(x.free_shipping) || truthy(x.is_free_shipping) ||
            truthy(x.freeShipping)) return 0;
        // shipping_fee_cent asal mein currency units hai ("172.71" = $172.71)
        const raw = x.shipping_fee_cent ?? x.shipping_fee ?? x.freight_fee ??
          x.freight_amount ?? x.shipping_amount ?? x.logistics_fee ??
          x.delivery_fee ?? x.shipping_fee_format ?? x.price;
        if (typeof raw === "string" && /free/i.test(raw)) return 0;
        const f = num(raw);
        return f == null ? null : Math.round(f * 100); })(),
    })).filter((o: FreightOption) =>
      o.minDays != null || o.maxDays != null || o.freightCents != null);
    return { options,
      ...(options.length ? {} : { error: msg || "Supplier returned no delivery options" }),
      debug: { ...base, success, msg, optionCount: rows.length,
        pricedCount: options.filter(o => o.freightCents != null).length } };
  })().finally(() => freightInflight.delete(key));
  freightInflight.set(key, job);
  return job;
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
