import type { Order } from "./db";

// PayPal Orders API v2 — server only. PAYPAL_CLIENT_ID / PAYPAL_SECRET /
// PAYPAL_WEBHOOK_ID sirf Cloudflare env secrets se, frontend/code/chat kabhi
// nahi. PAYPAL_MODE=sandbox test ke liye, warna live.
const base = () => (process.env.PAYPAL_MODE || "live").toLowerCase() === "sandbox"
  ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";

async function accessToken(): Promise<string | null> {
  const id = process.env.PAYPAL_CLIENT_ID || "", secret = process.env.PAYPAL_SECRET || "";
  if (!id || !secret) return null;
  try {
    const r = await fetch(`${base()}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
      signal: AbortSignal.timeout(20000),
    });
    const d: any = await r.json().catch(() => null);
    return r.ok && d?.access_token ? String(d.access_token) : null;
  } catch { return null; }
}

async function api(path: string, body?: any): Promise<any | null> {
  const token = await accessToken();
  if (!token) return null;
  try {
    const r = await fetch(`${base()}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    const d: any = await r.json().catch(() => null);
    return r.ok ? d : null;
  } catch { return null; }
}

export async function createPayPalOrder(order: Order, origin: string):
  Promise<{ url?: string; paypalOrderId?: string; error?: string }> {
  if (!process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_SECRET)
    return { error: "PayPal payment is not available yet" };
  const d = await api("/v2/checkout/orders", {
    intent: "CAPTURE",
    purchase_units: [{
      reference_id: order.id,
      custom_id: order.id,
      description: `Museshop order ${order.id}`,
      amount: { currency_code: "USD", value: (order.totalCents / 100).toFixed(2) },
    }],
    payment_source: {
      paypal: {
        experience_context: {
          brand_name: "Museshop",
          user_action: "PAY_NOW",
          return_url: `${origin}/checkout/paypal-return?order=${order.id}`,
          cancel_url: `${origin}/checkout`,
        },
      },
    },
  });
  const approve = d?.links?.find((l: any) => l.rel === "payer-action" || l.rel === "approve")?.href;
  if (!d?.id || !approve) return { error: "PayPal payment could not start" };
  return { url: String(approve), paypalOrderId: String(d.id) };
}

// Capture ke baad amount + custom_id verify — fake success kabhi nahi.
export async function capturePayPalOrder(paypalOrderId: string):
  Promise<{ orderId?: string; paidCents?: number; error?: string }> {
  const d = await api(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {});
  const unit = d?.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];
  if (d?.status !== "COMPLETED" || capture?.status !== "COMPLETED")
    return { error: "PayPal payment was not completed" };
  const value = parseFloat(capture?.amount?.value || "");
  if (capture?.amount?.currency_code !== "USD" || !Number.isFinite(value))
    return { error: "PayPal payment amount could not be verified" };
  return {
    orderId: String(capture.custom_id || unit.custom_id || unit.reference_id || ""),
    paidCents: Math.round(value * 100),
  };
}

// Webhook signature PayPal ki verify-webhook-signature API se check hoti hai
// (PAYPAL_WEBHOOK_ID dashboard mein webhook register karne par milta hai).
export async function verifyPayPalWebhook(headers: Headers, event: any): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID || "";
  if (!webhookId) return false;
  const d = await api("/v1/notifications/verify-webhook-signature", {
    auth_algo: headers.get("paypal-auth-algo") || "",
    cert_url: headers.get("paypal-cert-url") || "",
    transmission_id: headers.get("paypal-transmission-id") || "",
    transmission_sig: headers.get("paypal-transmission-sig") || "",
    transmission_time: headers.get("paypal-transmission-time") || "",
    webhook_id: webhookId,
    webhook_event: event,
  });
  return d?.verification_status === "SUCCESS";
}
