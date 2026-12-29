import crypto from "crypto";
import type { Order } from "./db";

// 2Checkout (Verifone) ConvertPlus hosted checkout — server only.
// TWOCHECKOUT_MERCHANT_CODE + TWOCHECKOUT_SECRET_WORD (buy-link signing) +
// TWOCHECKOUT_SECRET_KEY (IPN verify) sirf Cloudflare env secrets se.
// TODO: merchant account approve hone par dashboard ke test buy-link se
// parameter names (return-url / order-ext-ref) aur IPN field names ek dafa
// verify karne hain; tab tak confirm sirf signed IPN par hota hai, return
// URL par kabhi nahi — fake success mumkin nahi.
const lengthPrefixed = (values: string[]) =>
  values.map(v => `${Buffer.byteLength(v, "utf8")}${v}`).join("");
const hmac = (algo: string, secret: string, data: string) =>
  crypto.createHmac(algo, secret).update(data, "utf8").digest("hex");
const safeEq = (a: string, b: string) => {
  const x = Buffer.from(a.toLowerCase()), y = Buffer.from(b.toLowerCase());
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export function createTwoCheckoutLink(order: Order, origin: string):
  { url?: string; error?: string } {
  const merchant = process.env.TWOCHECKOUT_MERCHANT_CODE || "";
  const secretWord = process.env.TWOCHECKOUT_SECRET_WORD ||
    process.env.TWOCHECKOUT_SECRET_KEY || "";
  if (!merchant || !secretWord)
    return { error: "Card payment is not available yet" };
  const params: Record<string, string> = {
    merchant,
    dynamic: "1",
    currency: "USD",
    tpl: "default",
    prod: `Museshop order ${order.id}`,
    tangible: "1",
    price: (order.totalCents / 100).toFixed(2),
    type: "product",
    qty: "1",
    "order-ext-ref": order.id,
    "return-url": `${origin}/track?order=${order.id}&paid=1`,
    "return-type": "redirect",
  };
  // ConvertPlus signature: signed params naam ke hisaab se sort, har value
  // byte-length prefix ke saath, HMAC-SHA256 buy-link secret word se.
  const payload = lengthPrefixed(
    Object.keys(params).sort().map(k => params[k]));
  params.signature = hmac("sha256", secretWord, payload);
  const qs = new URLSearchParams(params).toString();
  return { url: `https://secure.2checkout.com/checkout/buy?${qs}` };
}

// IPN (form-encoded): tamam values received order mein, byte-length prefix,
// HMAC secret key se. SIGNATURE_SHA2_256 / SIGNATURE_SHA3_256 naye hain,
// HASH (HMAC-MD5) legacy hai — jo aaye wahi verify karo.
export function verifyTwoCheckoutIpn(
  entries: [string, string][],
): { ok: boolean; fields: Record<string, string> } {
  const secret = process.env.TWOCHECKOUT_SECRET_KEY || "";
  const fields: Record<string, string> = {};
  for (const [k, v] of entries) if (!(k in fields)) fields[k] = v;
  if (!secret) return { ok: false, fields };
  const sigFields = ["SIGNATURE_SHA2_256", "SIGNATURE_SHA3_256", "HASH"];
  const payload = lengthPrefixed(
    entries.filter(([k]) => !sigFields.includes(k)).map(([, v]) => v));
  if (fields.SIGNATURE_SHA2_256)
    return { ok: safeEq(hmac("sha256", secret, payload), fields.SIGNATURE_SHA2_256), fields };
  if (fields.SIGNATURE_SHA3_256)
    return { ok: safeEq(hmac("sha3-256", secret, payload), fields.SIGNATURE_SHA3_256), fields };
  if (fields.HASH)
    return { ok: safeEq(hmac("md5", secret, payload), fields.HASH), fields };
  return { ok: false, fields };
}

// IPN read receipt: IPN_PID[0], IPN_PNAME[0], IPN_DATE, abhi ki date —
// length-prefixed HMAC-SHA256, <sig> tag mein. Na mile to 2Checkout retry
// karta rehta hai.
export function twoCheckoutReceipt(fields: Record<string, string>): string {
  const secret = process.env.TWOCHECKOUT_SECRET_KEY || "";
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}` +
    `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  const payload = lengthPrefixed([
    fields["IPN_PID[]"] || fields["IPN_PID[0]"] || "",
    fields["IPN_PNAME[]"] || fields["IPN_PNAME[0]"] || "",
    fields.IPN_DATE || "", date,
  ]);
  return `<sig algo="sha2-256" date="${date}">${hmac("sha256", secret, payload)}</sig>`;
}
