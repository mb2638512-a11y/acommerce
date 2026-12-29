import { verifyTwoCheckoutIpn, twoCheckoutReceipt } from "@/lib/twocheckout";
import { confirmPaidOrder } from "@/lib/payments";

// 2Checkout IPN (form-encoded): signature verify -> payment complete par
// order confirmed + paid + supplier auto place. Jawab mein signed read
// receipt lazmi hai warna 2Checkout retry karta rehta hai.
// TODO: merchant account approve hone par asal IPN field names (ORDERSTATUS
// values, amount field) test order se verify karne hain.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = await req.text();
  const entries = [...new URLSearchParams(raw).entries()] as [string, string][];
  const { ok, fields } = verifyTwoCheckoutIpn(entries);
  if (!ok)
    return new Response("Invalid signature", { status: 400 });
  const status = String(fields.ORDERSTATUS || fields.ORDER_STATUS || "").toUpperCase();
  const complete = ["COMPLETE", "AUTHRECEIVED", "PAYMENT_AUTHORIZED", "APPROVED"]
    .includes(status);
  if (complete) {
    const orderId = String(fields.REFNOEXT || fields.EXTERNAL_REFERENCE ||
      fields["order-ext-ref"] || "").slice(0, 40);
    const amountRaw = fields.IPN_TOTALGENERAL || fields.TOTAL || fields.PRICE || "";
    const value = parseFloat(amountRaw);
    const paidCents = Number.isFinite(value) && value > 0
      ? Math.round(value * 100) : null;
    await confirmPaidOrder(orderId, paidCents, "2Checkout");
  }
  return new Response(twoCheckoutReceipt(fields), {
    status: 200, headers: { "Content-Type": "text/html" },
  });
}
