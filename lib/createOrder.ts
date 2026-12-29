import crypto from "crypto";
import { readDB, cleanText, type Order } from "./db";
import { saveOrder } from "./orders";
import { getLiveProduct } from "./catalog";

// Order creation shared: /api/orders (bank) aur /api/checkout/stripe (card)
// dono yahi use karte hain — price hamesha live catalog se verify, 25% markup
// catalog pricer mein already hai, delivery charge customer se nahi.
export async function createOrder(b: any, payment: "card" | "bank" | "paypal" | "twocheckout"):
  Promise<{ order?: Order; error?: string; status?: number }> {
  const name = cleanText(b?.name, 120), phone = cleanText(b?.phone, 40),
    address = cleanText(b?.address, 400), city = cleanText(b?.city, 120);
  const country = /^[A-Z]{2}$/.test(String(b?.country || "").toUpperCase())
    ? String(b.country).toUpperCase() : "PK";
  const rawItems = Array.isArray(b?.items) ? b.items.slice(0, 50) : [];
  if (!rawItems.length || !name || !phone || !address)
    return { error: "Missing order details", status: 400 };
  const items = [];
  for (const i of rawItems) {
    const { product: p } = await getLiveProduct(String(i?.id || "").slice(0, 120));
    if (!p) continue;
    const qty = Math.min(99, Math.max(1, Number(i?.qty) | 0 || 1));
    items.push({ id: p.id, name: p.name, qty, priceCents: p.priceCents,
      costCents: p.costCents, source: p.source, externalId: p.externalId,
      skuId: p.skuId, skuAttr: p.skuAttr });
  }
  if (!items.length) return { error: "No valid products", status: 400 };
  const db = readDB();
  let total = items.reduce((s, i) => s + i.priceCents * i.qty, 0);
  const coupon = db.coupons.find(c => c.active &&
    c.code === cleanText(b?.coupon, 40).toUpperCase());
  if (coupon) total = Math.round(total *
    (1 - Math.min(90, Math.max(0, coupon.percent)) / 100));
  const order: Order = {
    id: "MS" + crypto.randomBytes(6).toString("hex").toUpperCase(),
    items, totalCents: total, payment, status: "pending",
    name, phone, address, city, country,
    coupon: coupon?.code, createdAt: new Date().toISOString(),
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
    items: order.items.map(i => ({ name: i.name, qty: i.qty, priceCents: i.priceCents })),
  };
}
