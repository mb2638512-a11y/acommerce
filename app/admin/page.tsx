"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/utils";
import { BarChart, StatusPill } from "@/components/charts";

const SUP = [{ id: "aliexpress", label: "AliExpress", fields: [["appKey", "App Key"], ["appSecret", "App Secret"], ["accessToken", "Access token (OAuth)"], ["trackingId", "Affiliate tracking ID"]] }];
const STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];
const payLabel = (p: string) => p === "card" ? "Card (Stripe)" : p === "paypal" ? "PayPal" : p === "twocheckout" ? "Card (2Checkout)" : p === "cod" ? "Cash on Delivery (old)" : "Bank transfer";
const supplierCostOf = (o: any) => o.items.reduce((s: number, i: any) => s + (i.costCents || 0) * i.qty, 0) + (o.freightCents || 0);

export default function Admin() {
  const [pw, setPw] = useState(""); const [data, setData] = useState<any>(null);
  const [err, setErr] = useState(""); const [locked, setLocked] = useState<boolean | null>(null);
  const [keys, setKeys] = useState<any>({}); const [results, setResults] = useState<any[]>([]);
  const [coupon, setCoupon] = useState({ code: "", percent: 10 });
  const [settings, setSettings] = useState<any>(null); const [saved, setSaved] = useState("");
  const [pq, setPq] = useState(""); const [pcat, setPcat] = useState(""); const [products, setProducts] = useState<any[]>([]);
  const [ptotal, setPtotal] = useState<number | null>(null); const [searching, setSearching] = useState(false);
  const [orderFilter, setOrderFilter] = useState("all"); const [openOrder, setOpenOrder] = useState<string>("");
  const [busy, setBusy] = useState(""); const [answers, setAnswers] = useState<any>({});

  useEffect(() => { fetch("/api/admin?check=1").then(r => r.json())
    .then(d => setLocked(!d.adminConfigured)).catch(() => setLocked(null)); }, []);

  const call = async (body?: any) => {
    const r = await fetch("/api/admin", { method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "x-admin-password": pw },
      body: body ? JSON.stringify(body) : undefined });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || "Failed"); return d;
  };
  const load = async () => { try { const d = await call(); setData(d); setSettings(d.settings); setErr(""); }
    catch (e: any) { setErr(e.message); } };
  const act = async (label: string, fn: () => Promise<any>) => {
    setBusy(label); try { await fn(); await load(); } catch (e: any) { alert(e.message); } setBusy("");
  };

  if (!data) return <div className="mt-10 max-w-sm mx-auto bg-white rounded-3xl border p-6">
    <h1 className="text-xl font-black">Museshop Admin</h1><p className="text-sm text-zinc-500 mt-1">Owner only.</p>
    {locked === true
      ? <p className="mt-4 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-2xl p-4">
          Admin is locked: the <b>ADMIN_PASSWORD</b> secret is not set on the server yet.
          Add it in Cloudflare Workers &gt; museshop &gt; Settings &gt; Variables and Secrets, then reload this page.</p>
      : <form className="mt-4 grid gap-3" onSubmit={e => { e.preventDefault(); load(); }}>
          <input type="password" value={pw} onChange={e => setPw(e.target.value)} placeholder="Admin password" className="h-11 rounded-xl border px-3" />
          <Button size="lg">Open admin</Button>{err && <p className="text-sm text-red-600">{err}</p>}</form>}
  </div>;

  const d = data.dashboard || {};
  const featuredIds = new Set((data.featured || []).map((f: any) => f.id));
  const queue = data.orders.filter((o: any) => o.supplierOrderId && !o.supplierPaidAt && o.status !== "cancelled");
  const queueTotal = queue.reduce((s: number, o: any) => s + supplierCostOf(o), 0);
  const shownOrders = data.orders.filter((o: any) => orderFilter === "all" || o.status === orderFilter);
  const categories: string[] = [...new Set(products.map((p: any) => p.category).filter(Boolean))] as string[];
  const shownProducts = products.filter((p: any) => !pcat || p.category === pcat);

  const searchProducts = async () => {
    setSearching(true);
    try { const r = await call({ action: "searchProducts", q: pq }); setProducts(r.products || []); setPtotal(r.total); }
    catch (e: any) { alert(e.message); }
    setSearching(false);
  };

  return <div className="mt-5 space-y-5">
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="text-2xl font-black">Museshop Admin</h1>
      <nav className="flex flex-wrap gap-1 text-xs font-bold">
        {[["#dashboard", "Dashboard"], ["#automation", "Automation"], ["#products", "Products"],
          ["#orders", "Orders"], ["#questions", "Questions"], ["#supplier-queue", "Supplier payments"], ["#services", "Services"]]
          .map(([href, label]) => <a key={href} href={href} className="rounded-full border bg-white px-3 py-1.5 hover:bg-violet-50">{label}</a>)}
      </nav>
      <Button size="sm" variant="outline" className="ml-auto" onClick={load}>Refresh</Button>
    </div>

    {/* 1. Dashboard stats — real D1 orders, no fake numbers, groups mein saaf */}
    <section id="dashboard" className="space-y-4">
      {(() => {
        const totalOrders = d.totalOrders ?? data.orders.length;
        const paidOrders = d.paidOrders ?? 0;
        const revenue = d.revenueCents ?? 0;
        const profit = d.profitCents ?? 0;
        const unanswered = (data.questions || []).filter((q: any) => !q.answer).length;
        const attention = [
          (d.pending ?? 0) > 0 && `${d.pending} pending order${d.pending > 1 ? "s" : ""} to confirm`,
          queue.length > 0 && `${queue.length} supplier payment${queue.length > 1 ? "s" : ""} waiting (${money(queueTotal)})`,
          unanswered > 0 && `${unanswered} customer question${unanswered > 1 ? "s" : ""} to answer`,
        ].filter(Boolean) as string[];
        const groups: [string, [string, any, string?][]][] = [
          ["Money (paid orders only)", [
            ["Revenue", money(revenue)], ["Supplier cost", money(d.supplierCostCents ?? 0)],
            ["Profit", money(profit), revenue > 0 ? `${Math.round(profit / revenue * 100)}% of revenue` : undefined],
            ["Average order", paidOrders > 0 ? money(Math.round(revenue / paidOrders)) : "—"],
          ]],
          ["Orders", [
            ["Total", totalOrders],
            ["Paid", paidOrders, totalOrders > 0 ? `${Math.round(paidOrders / totalOrders * 100)}% paid` : undefined],
            ["Pending", d.pending ?? 0], ["Processing", d.processing ?? 0],
            ["Shipped", d.shipped ?? 0], ["Delivered", d.delivered ?? 0],
          ]],
          ["Catalog (live, not stored)", [
            ["Live products", (d.productsLive ?? data.productCount ?? 0).toLocaleString()],
            ["Categories synced", (d.categories ?? data.categories ?? 0).toLocaleString()],
            ["Pinned on homepage", (data.featured || []).length],
            ["Active coupons", (data.coupons || []).length],
          ]],
        ];
        return <>
          <div className={`rounded-3xl border p-4 ${attention.length
            ? "bg-amber-50 border-amber-200" : "bg-emerald-50 border-emerald-200"}`}>
            <p className="font-black text-sm">{attention.length
              ? "⚠️ Needs your attention" : "✓ All clear — nothing waiting"}</p>
            {attention.length > 0 && <ul className="mt-1.5 text-sm space-y-0.5">
              {attention.map(a => <li key={a}>• {a}</li>)}</ul>}
          </div>
          {groups.map(([title, cards]) => <div key={title}>
            <h2 className="text-xs font-black uppercase tracking-wider text-zinc-500">{title}</h2>
            <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-3">
              {cards.map(([k, v, sub]) => <div key={k} className="bg-white rounded-2xl border p-4">
                <p className="text-xs text-zinc-500 font-bold uppercase">{k}</p>
                <p className="text-2xl font-black mt-1">{v}</p>
                {sub && <p className="text-xs font-semibold text-zinc-500 mt-0.5">{sub}</p>}
              </div>)}
            </div>
          </div>)}
        </>;
      })()}
    </section>

    <section className="grid md:grid-cols-2 gap-4">
      <BarChart title="Orders by status" data={data.charts?.ordersByStatus || []} />
      <BarChart title="Orders by payment" data={data.charts?.ordersByPayment || []} />
      <BarChart title="Products by source" data={data.charts?.productsBySource || []} />
      <BarChart title="Top categories" data={data.charts?.topCategories || []} />
    </section>

    {/* 4. Automation settings */}
    <section id="automation" className="bg-white rounded-3xl border p-5">
      <h2 className="font-black text-lg">Automation</h2>
      <p className="text-sm text-zinc-500">These settings run the store automatically. Supplier payment itself stays manual (or AliExpress Auto-pay via PayPal) — it is never charged from here.</p>
      {settings && <div className="mt-4 grid sm:grid-cols-2 gap-4 text-sm">
        <label className="flex items-center justify-between gap-3 border rounded-2xl p-4 font-semibold">
          Auto place supplier order on payment
          <input type="checkbox" className="h-5 w-5 accent-violet-600" checked={!!settings.autoPlaceSupplierOrder}
            onChange={e => setSettings({ ...settings, autoPlaceSupplierOrder: e.target.checked })} /></label>
        <label className="flex items-center justify-between gap-3 border rounded-2xl p-4 font-semibold">
          Auto tracking sync
          <input type="checkbox" className="h-5 w-5 accent-violet-600" checked={!!settings.autoTrackingSync}
            onChange={e => setSettings({ ...settings, autoTrackingSync: e.target.checked })} /></label>
        {[["marginLowPercent", "Net margin % — cost under $5"],
          ["marginMidPercent", "Net margin % — cost $5–20"],
          ["marginHighPercent", "Net margin % — cost $20+"],
          ["paymentFeePercent", "Payment fee buffer %"],
          ["freightBufferPercent", "Freight buffer % of cost (estimate)"]]
          .map(([k, label]) => <label key={k} className="border rounded-2xl p-4 font-semibold">{label}
            <input type="number" min={0} max={90} step={0.5} value={settings[k] ?? ""}
              onChange={e => setSettings({ ...settings, [k]: +e.target.value })}
              className="mt-2 w-full h-10 rounded-xl border px-3" /></label>)}
        <label className="border rounded-2xl p-4 font-semibold">Freight estimate min $ / max $ (0 max = no cap)
          <span className="mt-2 flex gap-2">
            <input type="number" min={0} step={0.01} value={(settings.freightMinCents ?? 49) / 100}
              onChange={e => setSettings({ ...settings, freightMinCents: Math.round(+e.target.value * 100) })}
              className="w-full h-10 rounded-xl border px-3" />
            <input type="number" min={0} step={0.01} value={(settings.freightMaxCents ?? 999) / 100}
              onChange={e => setSettings({ ...settings, freightMaxCents: Math.round(+e.target.value * 100) })}
              className="w-full h-10 rounded-xl border px-3" /></span></label>
        <p className="text-xs text-zinc-500 sm:col-span-2">Price = supplier cost ÷ (1 − margin − fee), capped at the supplier original price, rounded to .49/.99. Delivery fee customer order ke sath alag deta hai — supplier ko user ke paisay se jati hai, munafa sirf product rate se.</p>
        <label className="border rounded-2xl p-4 font-semibold">Minimum rating filter (0 = off)
          <input type="number" min={0} max={5} step={0.1} value={settings.minRating}
            onChange={e => setSettings({ ...settings, minRating: +e.target.value })}
            className="mt-2 w-full h-10 rounded-xl border px-3" /></label>
        <label className="border rounded-2xl p-4 font-semibold">Maximum sell price $ (0 = off)
          <input type="number" min={0} step={1} value={Math.round((settings.maxPriceCents || 0) / 100)}
            onChange={e => setSettings({ ...settings, maxPriceCents: Math.round(+e.target.value * 100) })}
            className="mt-2 w-full h-10 rounded-xl border px-3" /></label>
        <div className="flex items-end gap-2">
          <Button disabled={busy === "settings"} onClick={() => act("settings", async () => {
            const r = await call({ action: "saveSettings", ...settings }); setSettings(r.settings); setSaved("Saved ✓"); })}>
            Save automation settings</Button>
          {saved && <span className="text-emerald-600 font-bold">{saved}</span>}
        </div>
      </div>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy === "tracking"} onClick={() => act("tracking", async () => {
          const r = await call({ action: "syncAllTracking" });
          alert(`Tracking sync: ${r.synced}/${r.checked} updated${r.failed ? `, ${r.failed} not ready yet` : ""}`); })}>
          Sync all tracking now</Button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input placeholder="CODE" value={coupon.code} onChange={e => setCoupon({ ...coupon, code: e.target.value })} className="h-10 rounded-xl border px-3 uppercase" />
        <input type="number" value={coupon.percent} onChange={e => setCoupon({ ...coupon, percent: +e.target.value })} className="h-10 w-20 rounded-xl border px-3" />
        <Button size="sm" variant="outline" onClick={() => act("coupon", () => call({ action: "addCoupon", ...coupon }))}>Create coupon</Button>
        <span className="text-sm text-zinc-500">{data.coupons.map((c: any) => `${c.code} −${c.percent}%`).join(" · ")}</span>
      </div>
    </section>

    {/* 2. Products: live search, pin featured */}
    <section id="products" className="bg-white rounded-3xl border p-5">
      <h2 className="font-black text-lg">Products</h2>
      <p className="text-sm text-zinc-500">Live supplier search. Pin a product and it appears first on the homepage. Cost is owner-only.</p>
      <form className="mt-4 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); searchProducts(); }}>
        <input value={pq} onChange={e => setPq(e.target.value)} placeholder="Search live products… e.g. wireless earbuds"
          className="flex-1 min-w-52 h-11 rounded-full border px-4" />
        <Button disabled={searching}>{searching ? "Searching…" : "Search"}</Button>
        {categories.length > 0 && <select value={pcat} onChange={e => setPcat(e.target.value)} className="h-11 rounded-full border px-3 text-sm">
          <option value="">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}</select>}
      </form>
      {ptotal != null && <p className="text-xs text-zinc-500 mt-2">{ptotal.toLocaleString()} live results · showing {shownProducts.length}</p>}
      {(data.featured || []).length > 0 && <div className="mt-4">
        <p className="text-sm font-black">📌 Pinned on homepage ({data.featured.length})</p>
        <ul className="mt-2 space-y-1 text-sm">{data.featured.map((f: any) =>
          <li key={f.id} className="flex items-center gap-2 border rounded-xl px-3 py-2">
            {f.imageUrl && <img src={f.imageUrl} alt="" className="h-8 w-8 rounded-lg object-cover" />}
            <span className="flex-1 truncate font-semibold">{f.name}</span>
            <span className="text-zinc-500">cost {money(f.costCents)}</span>
            <Button size="sm" variant="outline" onClick={() => act("unpin", () => call({ action: "unpinProduct", id: f.id }))}>Unpin</Button>
          </li>)}</ul></div>}
      {shownProducts.length > 0 && <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm"><thead><tr className="text-left text-zinc-500">
          <th className="py-2">Product</th><th>Category</th><th>Cost</th><th>Freight</th><th>Fee</th><th>Sell</th><th>Net profit</th><th>Rating</th><th>Sold</th><th></th></tr></thead>
          <tbody>{shownProducts.map((p: any) => <tr key={p.id} className="border-t">
            <td className="py-2 font-semibold"><div className="flex items-center gap-2">
              {p.imageUrl && <img src={p.imageUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />}
              <span className="max-w-72 truncate">{p.name}</span></div></td>
            <td>{p.category}</td><td>{money(p.costCents)}</td>
            <td>{money(p.freightCents || 0)}{p.freightEstimated ? " est" : ""}</td>
            <td>{money(p.feeCents || 0)}</td><td className="font-bold">{money(p.priceCents)}</td>
            <td className="font-bold text-emerald-700">{money(p.profitCents ?? (p.priceCents - p.costCents))}{p.marginPercent != null ? ` (${p.marginPercent}%)` : ""}</td>
            <td>★ {Number(p.rating || 0).toFixed(1)}</td><td>{p.soldCount ?? "—"}</td>
            <td>{featuredIds.has(p.id)
              ? <Button size="sm" variant="outline" onClick={() => act("unpin", () => call({ action: "unpinProduct", id: p.id }))}>📌 Pinned</Button>
              : <Button size="sm" onClick={() => act("pin", () => call({ action: "pinProduct", product: p }))}>Pin to homepage</Button>}</td>
          </tr>)}</tbody></table></div>}
    </section>

    {/* 3. Supplier payment queue */}
    <section id="supplier-queue" className="bg-white rounded-3xl border p-5">
      <h2 className="font-black text-lg">Supplier payment queue</h2>
      <p className="text-sm text-zinc-500">Orders placed with the supplier but not paid yet. Pay them in one place, then mark paid.
        Total to pay: <b className="text-zinc-900">{money(queueTotal)}</b> ({queue.length} orders)</p>
      {queue.length === 0 ? <p className="text-sm text-emerald-600 font-bold mt-3">✓ Nothing waiting — supplier payments are clear.</p>
        : <ul className="mt-3 space-y-2 text-sm">{queue.map((o: any) =>
          <li key={o.id} className="flex flex-wrap items-center gap-2 border rounded-2xl px-4 py-3">
            <b>{o.id}</b><span className="text-zinc-500">Supplier order {o.supplierOrderId}</span>
            <span className="font-black">{money(supplierCostOf(o))}</span>
            <span className="text-zinc-500">{o.items.map((i: any) => `${i.name} ×${i.qty}`).join(", ").slice(0, 90)}</span>
            <Button size="sm" className="ml-auto" onClick={() => act("paid", () => call({ action: "markSupplierPaid", id: o.id }))}>Mark supplier paid</Button>
          </li>)}</ul>}
    </section>

    {/* 3. Orders */}
    <section id="orders" className="bg-white rounded-3xl border p-5 overflow-x-auto">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-black text-lg">Orders</h2>
        <div className="flex flex-wrap gap-1 ml-auto text-xs font-bold">
          {["all", ...STATUSES].map(s => <button key={s} onClick={() => setOrderFilter(s)}
            className={`rounded-full px-3 py-1.5 border capitalize ${orderFilter === s ? "grad text-white" : "bg-white hover:bg-violet-50"}`}>
            {s} ({s === "all" ? data.orders.length : data.orders.filter((o: any) => o.status === s).length})</button>)}
        </div>
      </div>
      {shownOrders.length === 0 ? <p className="text-sm text-zinc-500 mt-3">No orders here yet.</p> :
        <table className="mt-3 w-full text-sm"><thead><tr className="text-left text-zinc-500">
          <th className="py-2">ID</th><th>Customer</th><th>Payment</th><th>Total</th><th>Profit</th><th>Status</th><th></th></tr></thead>
          <tbody>{shownOrders.map((o: any) => <>
            <tr key={o.id} className="border-t">
              <td className="py-2 font-bold">{o.id}<div className="text-xs text-zinc-400 font-normal">{new Date(o.createdAt).toLocaleString()}</div></td>
              <td>{o.name} · {o.phone}<div className="text-xs text-zinc-500">{o.city}{o.country ? `, ${o.country}` : ""}</div></td>
              <td>{payLabel(o.payment)}
                <div className="text-xs mt-1 space-x-1">
                  {o.paidAt ? <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 font-bold">Customer paid</span>
                    : <span className="rounded-full bg-zinc-100 text-zinc-500 px-2 py-0.5 font-bold">Customer unpaid</span>}
                  {o.supplierOrderId && (o.supplierPaidAt
                    ? <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 font-bold">Supplier paid</span>
                    : <span className="rounded-full bg-amber-100 text-amber-700 px-2 py-0.5 font-bold">Supplier unpaid</span>)}
                </div>
                {o.adminNote && <div className="text-xs text-red-600 mt-1">{o.adminNote}</div>}</td>
              <td className="font-bold">{money(o.totalCents)}</td>
              <td>{money(o.totalCents - supplierCostOf(o))}</td>
              <td><select value={o.status} onChange={e => act("status", () => call({ action: "orderStatus", id: o.id, status: e.target.value }))}
                className="border rounded-lg h-8 px-2 capitalize">{STATUSES.map(s => <option key={s}>{s}</option>)}</select></td>
              <td><Button size="sm" variant="outline" onClick={() => setOpenOrder(openOrder === o.id ? "" : o.id)}>
                {openOrder === o.id ? "Hide" : "Details"}</Button></td>
            </tr>
            {openOrder === o.id && <tr key={o.id + "-detail"} className="border-t bg-violet-50/50">
              <td colSpan={7} className="py-4 px-3">
                <div className="grid md:grid-cols-2 gap-4 text-sm">
                  <div><p className="font-black">Items</p>
                    <ul className="mt-1 space-y-1">{o.items.map((i: any, ix: number) =>
                      <li key={ix}>{i.name} ×{i.qty} — sell {money(i.priceCents)} · cost {money(i.costCents || 0)}
                        {i.freightCents != null ? ` · freight ${money(i.freightCents)}${i.freightEstimated ? " est" : ""}` : ""}
                        {i.feeCents != null ? ` · fee ${money(i.feeCents)}` : ""}
                        {i.profitCents != null ? ` · profit ${money(i.profitCents)}` : ""}</li>)}</ul>
                    <p className="mt-2 text-zinc-600">Supplier cost total: <b>{money(supplierCostOf(o))}</b>
                      {o.deliveryFeeCents||o.freightCents ? ` · Delivery fee ${money(o.deliveryFeeCents??o.freightCents)} — PAID BY CUSTOMER with order` : " · Delivery fee Free"}</p></div>
                  <div><p className="font-black">Customer & delivery</p>
                    <p className="mt-1">{o.name} · {o.phone}<br />{o.address}, {o.city}{o.country ? `, ${o.country}` : ""}</p>
                    <p className="mt-2 text-zinc-600">Payment: {payLabel(o.payment)}{o.paidAt ? ` · paid ${new Date(o.paidAt).toLocaleString()}` : " · not paid yet"}
                      {o.coupon ? ` · coupon ${o.coupon}` : ""}</p>
                    <p className="text-zinc-600">Supplier order: {o.supplierOrderId || "not placed yet"}
                      {o.trackingNumber ? ` · Tracking ${o.trackingNumber}` : ""}
                      {o.trackingStatus ? ` · ${o.trackingStatus}` : ""}</p></div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {o.status === "pending" && <Button size="sm" onClick={() => act("confirm", () => call({ action: "orderStatus", id: o.id, status: "confirmed" }))}>Confirm order</Button>}
                  {o.status === "confirmed" && !o.supplierOrderId &&
                    <Button size="sm" onClick={() => { if (!window.confirm("Place supplier order now? It is created unpaid — supplier payment stays manual (or AliExpress Auto-pay via PayPal) until that is switched on.")) return;
                      act("place", () => call({ action: "placeSupplierOrder", id: o.id })); }}>Place supplier order</Button>}
                  {o.supplierOrderId && <Button size="sm" variant="outline"
                    onClick={() => act("sync", () => call({ action: "syncTracking", id: o.id }))}>Sync tracking</Button>}
                  {o.supplierOrderId && !o.supplierPaidAt && <Button size="sm" variant="outline"
                    onClick={() => act("paid", () => call({ action: "markSupplierPaid", id: o.id }))}>Mark supplier paid</Button>}
                  {o.status !== "delivered" && o.status !== "cancelled" &&
                    <Button size="sm" variant="outline" onClick={() => act("delivered", () => call({ action: "orderStatus", id: o.id, status: "delivered" }))}>Mark delivered</Button>}
                  <Button size="sm" variant="outline" onClick={() => {
                    const note = window.prompt("Refund note (refund itself is done in the payment gateway):");
                    if (note != null) act("refund", () => call({ action: "refundNote", id: o.id, note })); }}>Refund note</Button>
                </div>
              </td></tr>}
          </>)}</tbody></table>}
    </section>

    {/* Existing services + supplier keys */}
    <section id="questions" className="bg-white rounded-3xl border p-5">
      <h2 className="font-black text-lg">Customer questions</h2>
      <p className="text-sm text-zinc-500">Answer here — the answer appears on the product page. Unanswered questions stay hidden from customers.</p>
      {(data.questions || []).length === 0
        ? <p className="mt-3 text-sm text-zinc-500">No questions yet.</p>
        : <div className="mt-3 grid gap-3">{(data.questions || []).map((q: any) => (
          <div key={q.id} className="border rounded-2xl p-4">
            <p className="text-sm"><b>Q:</b> {q.question} <span className="text-zinc-400">— {q.name} · product {q.productId}</span></p>
            {q.answer
              ? <p className="mt-1 text-sm text-zinc-600"><b className="text-violet-700">Your answer:</b> {q.answer}</p>
              : <form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault();
                  act("answer" + q.id, () => call({ action: "answerQuestion", id: q.id, answer: answers[q.id] || "" })); }}>
                  <input required value={answers[q.id] || ""} placeholder="Write your answer…"
                    onChange={e => setAnswers({ ...answers, [q.id]: e.target.value })}
                    className="flex-1 h-11 rounded-xl border px-3 text-sm" />
                  <Button disabled={busy === "answer" + q.id}>Answer</Button>
                </form>}
          </div>))}
        </div>}
    </section>

    <section id="services" className="bg-white rounded-3xl border p-5">
      <h2 className="font-black text-lg">Backend Services</h2>
      <div className="mt-4 grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{(data.services || []).map((sv: any) =>
        <div key={sv.name} className="border rounded-2xl p-4">
          <div className="flex items-start justify-between gap-2"><p className="font-bold text-sm">{sv.name}</p><StatusPill status={sv.status} /></div>
          <p className="text-[11px] uppercase tracking-wide text-violet-600 font-bold mt-1">{sv.type}</p>
          <p className="text-xs text-zinc-500 mt-1">{sv.detail}</p></div>)}</div>
    </section>

    <section className="bg-white rounded-3xl border p-5">
      <h2 className="font-black text-lg">Supplier API keys</h2>
      <p className="text-sm text-zinc-500">Keys stay on this server only. Never share them in chat.</p>
      <div className="mt-4 grid md:grid-cols-2 gap-4">{SUP.map(s => {
        const st = data.suppliers.find((x: any) => x.name === s.id);
        return <div key={s.id} className="border rounded-2xl p-4">
          <p className="font-bold">{s.label} <span className={`text-xs rounded-full px-2 py-0.5 ${st?.connected ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-500"}`}>{st?.connected ? "key saved" : "not connected"}</span></p>
          {s.fields.map(([f, label]) => <input key={f} type="password" placeholder={label} value={keys[s.id]?.[f] || ""}
            onChange={e => setKeys({ ...keys, [s.id]: { ...keys[s.id], [f]: e.target.value } })}
            className="mt-2 w-full h-10 rounded-xl border px-3 text-sm" />)}
          <Button size="sm" className="mt-3" onClick={() => act("key", () => call({ action: "saveKey", supplier: s.id, key: keys[s.id] || {} }))}>Save key</Button>
        </div>;
      })}</div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={async () => { const d = await call({ action: "testAll" }); setResults(d.results); }}>Test connected APIs</Button>
        <Button variant="outline" onClick={() => act("sync", async () => { const d = await call({ action: "syncAll" }); setResults(d.results); })}>Refresh live catalog</Button>
      </div>
      {results.length > 0 && <ul className="mt-3 text-sm space-y-1">{results.map(r =>
        <li key={r.supplier}><b className="capitalize">{r.supplier}</b>: {r.connected ? "✅ connected" : "❌ not connected"} {r.detail || r.error || ""}</li>)}</ul>}
      {data.syncLogs.length > 0 && <div className="mt-5 text-xs text-zinc-500 space-y-1">
        {data.syncLogs.slice(0, 5).map((l: any, i: number) =>
          <p key={i}>{new Date(l.at).toLocaleString()} · {l.supplier}: {l.message}</p>)}</div>}
      <p className="text-xs text-zinc-400 mt-4">Subscribers: {data.subscribers.length} · Storage products: 0 (live API only)</p>
    </section>
  </div>;
}
