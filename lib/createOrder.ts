import crypto from "crypto";
import { cleanText, type Order } from "./db";
import { saveOrder } from "./orders";
import { listCoupons } from "./settings";
import { getLiveProduct } from "./catalog";

// Order creation shared: /api/orders (bank) aur /api/checkout/stripe (card)
// dono yahi use karte hain — price hamesha live catalog se verify,
// net-margin pricing model catalog pricer mein hai, delivery charge
// customer se nahi. Cost/freight/fee/munafa snapshot admin ke liye save
// hota hai, customer ko sirf qeemat jati hai (publicOrder).
export async function createOrder(b: any, payment: "card" | "bank" | "paypal" | "twocheckout"):
  Promise<{ order?: Order; error?: string; status?: number }> {
  const name = cleanText(b?.name, 120), phone = cleanText(b?.phone, 40),
    address = cleanText(b?.address, 400), city = cleanText(b?.city, 120);
  const country = /^[A-Z]{2}$/.test(String(b?.country || "").toUpperCase())
    ? String(b.country).toUpperCase() : "PK";
  const rawItems = Array.isArray(b?.items) ? b.items.slice(0, 50) : [];
  if (!rawItems.length) return { error: "Your cart is empty", status: 400 };
  if (name.length < 2) return { error: "Please enter your full name", status: 400 };
  if (!/^[+()\d][\d\s()+-]{6,19}$/.test(phone))
    return { error: "Please enter a valid phone number", status: 400 };
  if (address.length < 8)
    return { error: "Please enter your complete delivery address", status: 400 };
  if (city.length < 2) return { error: "Please enter your city", status: 400 };
  const items = [];
  for (const i of rawItems) {
    const { product: p } = await getLiveProduct(String(i?.id || "").slice(0, 120), country);
    if (!p) continue;
    const qty = Math.min(99, Math.max(1, Number(i?.qty) | 0 || 1));
    const variant = i?.skuId && p.variants
      ? p.variants.find(v => v.skuId === String(i.skuId).slice(0, 60)) : undefined;
    items.push({ id: p.id, name: variant?.label && variant.label !== "Standard"
        ? `${p.name} (${variant.label})` : p.name, qty,
      priceCents: variant?.priceCents || p.priceCents,
      costCents: variant?.costCents || p.costCents,
      freightCents: variant?.freightCents ?? p.freightCents,
      freightEstimated: variant?.freightEstimated ?? p.freightEstimated,
      feeCents: variant?.feeCents ?? p.feeCents,
      profitCents: variant?.profitCents ?? p.profitCents,
      marginPercent: variant?.marginPercent ?? p.marginPercent,
      originalCostCents: variant?.originalCostCents ?? p.originalCostCents,
      source: p.source,
      externalId: p.externalId,
      skuId: variant?.skuId || p.skuId, skuAttr: variant?.skuAttr || p.skuAttr });
  }
  if (!items.length) return { error: "No valid products", status: 400 };
  let total = items.reduce((s, i) => s + i.priceCents * i.qty, 0);
  const coupon = (await listCoupons()).find(c => c.active &&
    c.code === cleanText(b?.coupon, 40).toUpperCase());
  if (coupon) total = Math.round(total *
    (1 - Math.min(90, Math.max(0, coupon.percent)) / 100));
  const order: Order = {
    id: "MS" + crypto.randomBytes(6).toString("hex").toUpperCase(),
    items, totalCents: total, payment, status: "pending",
    name, phone, address, city, country,
    coupon: coupon?.code, note: cleanText(b?.note,300)||undefined, createdAt: new Date().toISOString(),
    freightCents: items.reduce((s, i) => s + (i.freightCents || 0) * i.qty, 0),
    adminNote: "NEW ORDER — needs review",
  };
  await saveOrder(order);
  return { order };
}

// Public response: customer PII/cost kabhi wapas nahi.
export function publicOrder(order: Order) {
  return {
    id: order.id, totalCents: order.totalCents, payment: order.payment,
    status: order.status, country: order.country || "PK",
    coupon: order.coupon, createdAt: order.createdAt,
    trackPath: `/track?order=${order.id}`,
    items: order.items.map(i => ({ name: i.name, qty: i.qty, priceCents: i.priceCents })),
  };
}
