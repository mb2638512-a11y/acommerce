"use client"; import { useEffect, useState } from "react"; import Link from "next/link";
import { Button } from "@/components/ui/button";

// PayPal approval ke baad wapas yahan: capture server par hota hai, phir
// tracking page. Capture fail ho to saaf error, jhooti confirmation nahi.
export default function PayPalReturn() {
  const [msg, setMsg] = useState("Confirming your PayPal payment…");
  const [orderId, setOrderId] = useState("");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const order = q.get("order") || "", token = q.get("token") || "";
    setOrderId(order);
    if (!token) { setMsg("Payment was not completed. Please try again from checkout."); return; }
    fetch("/api/checkout/paypal/capture", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: order, paypalOrderId: token }),
    }).then(async r => {
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) window.location.href = `/track?order=${order}&paid=1`;
      else setMsg(d.error || "Payment could not be confirmed. Please contact us with your order ID.");
    }).catch(() => setMsg("Payment could not be confirmed. Please contact us with your order ID."));
  }, []);
  return <div className="mt-10 bg-white rounded-3xl border p-8 text-center">
    <h1 className="text-2xl font-black">PayPal payment</h1>
    <p className="mt-2 text-zinc-600">{msg}</p>
    {orderId && <p className="mt-1 text-sm text-zinc-500">Order ID <b>{orderId}</b></p>}
    <Link href="/checkout"><Button className="mt-5" variant="outline">Back to checkout</Button></Link>
  </div>;
}
