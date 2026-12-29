import crypto from "crypto";
import type { Order } from "./db";

// Stripe server-only helpers. Secret keys sirf Cloudflare env secrets se
// (STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET) — frontend/code/chat kabhi nahi.

export async function createStripeCheckoutSession(order: Order, origin: string):
  Promise<{ url?: string; error?: string }> {
  const secret = process.env.STRIPE_SECRET_KEY || "";
  if (!secret) return { error: "Card payment is not available yet" };
  const params = new URLSearchParams({
    mode: "payment",
    success_url: `${origin}/track?order=${order.id}&paid=1`,
    cancel_url: `${origin}/checkout`,
    client_reference_id: order.id,
    "metadata[order_id]": order.id,
    "payment_intent_data[metadata][order_id]": order.id,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(order.totalCents),
    "line_items[0][price_data][product_data][name]": `Museshop order ${order.id}`,
  });
  try {
    const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params, signal: AbortSignal.timeout(20000),
    });
    const d: any = await r.json().catch(() => null);
    if (!r.ok || !d?.url)
      return { error: String(d?.error?.message || "Card payment could not start") };
    return { url: String(d.url) };
  } catch { return { error: "Card payment could not start" }; }
}

// Stripe webhook signature: header "t=<ts>,v1=<hmac>" — HMAC SHA256 of
// "<t>.<rawBody>" with webhook secret, timing-safe compare, 5 min tolerance.
export function verifyStripeSignature(rawBody: string, header: string,
  secret: string, toleranceSec = 300): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map(p => {
    const i = p.indexOf("="); return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
  }));
  const t = Number(parts.t), v1 = parts.v1 || "";
  if (!Number.isFinite(t) || !v1) return false;
  if (Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = crypto.createHmac("sha256", secret)
    .update(`${parts.t}.${rawBody}`).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(v1);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
