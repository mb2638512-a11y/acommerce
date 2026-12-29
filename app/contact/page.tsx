import Link from "next/link";
export const metadata={title:"Contact — Museshop",description:"How to contact Museshop about your order."};
export default function Contact(){
 return <div className="mt-6 max-w-3xl mx-auto bg-white rounded-3xl border p-6 sm:p-8">
  <h1 className="text-2xl font-black">Contact us</h1>
  <p className="mt-3 text-sm text-zinc-600 leading-relaxed">The fastest way to get help with an order is to check it first on our <Link className="text-violet-700 underline" href="/track">Track order page</Link> using your order ID — you can see its status and tracking number there at any time.</p>
  <section className="mt-6"><h2 className="font-bold text-zinc-900">Order problems</h2>
   <p className="mt-2 text-sm text-zinc-600 leading-relaxed">If your parcel has not arrived within the estimated delivery time, or you received a wrong or damaged item, keep your order ID ready and see our <Link className="text-violet-700 underline" href="/refund-policy">Refund Policy</Link> — it explains exactly how we reship or refund your order.</p></section>
  <section className="mt-6"><h2 className="font-bold text-zinc-900">Before you order</h2>
   <p className="mt-2 text-sm text-zinc-600 leading-relaxed">Delivery times, tracking and customs charges are explained in our <Link className="text-violet-700 underline" href="/shipping-policy">Shipping Policy</Link>. Payment, refunds and your responsibilities are covered in our <Link className="text-violet-700 underline" href="/terms">Terms of Service</Link> and <Link className="text-violet-700 underline" href="/privacy-policy">Privacy Policy</Link>.</p></section>
  <section className="mt-6"><h2 className="font-bold text-zinc-900">Response time</h2>
   <p className="mt-2 text-sm text-zinc-600 leading-relaxed">We reply to customer messages as quickly as we can, normally within 1–2 business days. Always include your order ID so we can find your order right away.</p></section>
 </div>;
}
