"use strict";
// Museshop Admin — alag site, backend store API se baat karti hai.
// Password sirf memory (session) mein rehta hai, kahin save nahi hota.
const API_BASE = "https://museshop.omnitrade-agi.workers.dev";
let password = "";
let data = null;
let orderFilter = "all";

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (cents) => "$" + ((Number(cents) || 0) / 100).toFixed(2);

async function api(path, options = {}) {
  const res = await fetch(API_BASE + path, {
    ...options,
    headers: { "Content-Type": "application/json", "x-admin-password": password, ...(options.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || ("Request failed (" + res.status + ")"));
  return body;
}
const post = (payload) => api("/api/admin", { method: "POST", body: JSON.stringify(payload) });

function notice(text) {
  const el = $("notice");
  el.textContent = text;
  el.hidden = !text;
  if (text) setTimeout(() => { el.hidden = true; }, 6000);
}

async function load() {
  data = await api("/api/admin");
  render();
}

function render() {
  const d = data.dashboard || {};
  const stats = [
    ["Total orders", d.totalOrders], ["Paid orders", d.paidOrders],
    ["Revenue (paid)", money(d.revenueCents)], ["Supplier cost (paid)", money(d.supplierCostCents)],
    ["Profit (paid)", money(d.profitCents)],
    ["Pending supplier payments", d.pendingSupplierPayments + " · " + money(d.pendingSupplierAmountCents)],
    ["Pending", d.pending], ["Processing", d.processing],
    ["Shipped", d.shipped], ["Delivered", d.delivered],
    ["Live catalog products (not stored)", Number(d.productsLive || 0).toLocaleString()],
    ["Categories (deep sync" + (d.categoriesSyncing ? ", syncing…" : "") + ")", d.categories],
  ];
  const sy = d.sync || {};
  if (sy.categoriesTotal != null) stats.push(
    ["Categories expanded / pending", (sy.expanded || 0) + " / " + (sy.pendingExpand || 0)],
    ["Category sync complete", sy.complete ? "Yes" : "No — still expanding"],
    ["Last category sync", sy.lastSyncAt ? new Date(sy.lastSyncAt).toLocaleString() : "—"],
    ["Supplier feeds", sy.feedCount || 0],
    ["Feed products (sum, overlap)", Number(sy.feedProductsSum || 0).toLocaleString()],
    ["Product categories merged", sy.productCategoriesMerged || 0],
  );
  $("stats").innerHTML = stats.map(([label, value]) =>
    `<div class="stat"><b>${esc(value ?? 0)}</b><span>${esc(label)}</span></div>`).join("");

  const s = data.settings || {};
  $("set-margin-low").value = s.marginLowPercent ?? 25;
  $("set-margin-mid").value = s.marginMidPercent ?? 20;
  $("set-margin-high").value = s.marginHighPercent ?? 15;
  $("set-fee").value = s.paymentFeePercent ?? 4;
  $("set-freight-pct").value = s.freightBufferPercent ?? 12;
  $("set-freight-min").value = (s.freightMinCents ?? 49) / 100;
  $("set-freight-max").value = (s.freightMaxCents ?? 999) / 100;
  $("set-rating").value = s.minRating ?? 0;
  $("set-maxprice").value = s.maxPriceCents ? s.maxPriceCents / 100 : 0;
  $("set-auto-place").checked = s.autoPlaceSupplierOrder !== false;
  $("set-auto-track").checked = s.autoTrackingSync !== false;

  renderPinned();
  renderOrders();
  renderQuestions();
  renderSupplierQueue();
}

function productCard(p, pinned) {
  return `<div class="product">
    ${p.imageUrl ? `<img src="${esc(p.imageUrl)}" alt="" loading="lazy">` : ""}
    <div class="body">
      <div class="name">${esc(p.name)}</div>
      <div class="muted">${esc(p.category || "")} · ★ ${esc(p.rating || "-")}${p.soldCount ? " · " + esc(p.soldCount) + " sold" : ""}</div>
      <div>Cost ${money(p.costCents)} · Freight ${money(p.freightCents || 0)}${p.freightEstimated ? " est" : ""} · Fee ${money(p.feeCents || 0)} · Sell <b>${money(p.priceCents)}</b> · Profit <b>${money(p.profitCents ?? 0)}</b>${p.marginPercent != null ? " (" + esc(p.marginPercent) + "%)" : ""}</div>
      ${pinned
        ? `<button class="small ghost" data-unpin="${esc(p.id)}">Unpin</button>`
        : `<button class="small" data-pin="${esc(p.id)}">Pin to homepage</button>`}
    </div>
  </div>`;
}

let lastSearch = [];
function renderPinned() {
  const featured = data.featured || [];
  $("pinned").innerHTML = featured.length
    ? `<h3>Pinned to homepage (${featured.length})</h3><div class="grid">${featured.map((p) => productCard(p, true)).join("")}</div>`
    : "";
}

const STATUSES = ["all", "pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];
function supplierCost(o) {
  return (o.items || []).reduce((sum, i) => sum + (i.costCents || 0) * i.qty, 0) + (o.freightCents || 0);
}
function badges(o) {
  return [
    o.paidAt ? '<span class="badge green">Customer paid</span>' : '<span class="badge amber">Customer unpaid</span>',
    o.supplierOrderId
      ? (o.supplierPaidAt ? '<span class="badge green">Supplier paid</span>' : '<span class="badge red">Supplier unpaid</span>')
      : '<span class="badge grey">No supplier order</span>',
  ].join(" ");
}
function orderCard(o) {
  const items = (o.items || []).map((i) =>
    `<div>${esc(i.qty)} × ${esc(i.name || i.productId || i.id || "Item")} — sell ${money(i.priceCents)} · cost ${money(i.costCents)}${i.freightCents != null ? " · freight " + money(i.freightCents) + (i.freightEstimated ? " est" : "") : ""}${i.feeCents != null ? " · fee " + money(i.feeCents) : ""}${i.profitCents != null ? " · profit " + money(i.profitCents) : ""}</div>`).join("");
  return `<div class="card">
    <div class="order-head" data-toggle="${esc(o.id)}">
      <div class="grow"><b>${esc(o.id)}</b><br><span class="muted">${esc(new Date(o.createdAt).toLocaleString())} · ${esc(o.name)} · ${esc(o.country || "")}</span></div>
      <span class="badge">${esc(o.status)}</span> ${badges(o)}
      <b>${money(o.totalCents)}</b>
    </div>
    <div class="order-detail" id="detail-${esc(o.id)}" hidden>
      <div>${items}</div>
      <div>Customer: ${esc(o.name)} · ${esc(o.phone)}<br>${esc(o.address)}, ${esc(o.city || "")}, ${esc(o.country || "")}</div>
      <div>Payment: ${esc(o.payment)}${o.paidAt ? " · paid " + esc(new Date(o.paidAt).toLocaleString()) : ""}
        · Delivery fee ${money(o.deliveryFeeCents??o.freightCents??0)} PAID BY CUSTOMER · Supplier cost ${money(supplierCost(o))} · Profit ${money(o.totalCents - supplierCost(o))}</div>
      <div>Supplier order: ${esc(o.supplierOrderId || "-")} · Tracking: ${esc(o.trackingNumber || "-")} ${esc(o.trackingStatus || "")}</div>
      ${o.adminNote ? `<div class="error">${esc(o.adminNote)}</div>` : ""}
      <div class="actions">
        <select data-status="${esc(o.id)}">
          ${STATUSES.slice(1).map((s) => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}
        </select>
        <button class="small" data-action="placeSupplierOrder" data-id="${esc(o.id)}">Place supplier order</button>
        <button class="small ghost" data-action="syncTracking" data-id="${esc(o.id)}">Sync tracking</button>
        <button class="small ghost" data-action="markSupplierPaid" data-id="${esc(o.id)}">Mark supplier paid</button>
        <button class="small ghost" data-action="refundNote" data-id="${esc(o.id)}">Refund note</button>
      </div>
    </div>
  </div>`;
}
function renderOrders() {
  const orders = data.orders || [];
  $("order-filters").innerHTML = STATUSES.map((s) => {
    const count = s === "all" ? orders.length : orders.filter((o) => o.status === s).length;
    return `<button class="small filter-btn ${orderFilter === s ? "active" : ""}" data-filter="${s}">${s} (${count})</button>`;
  }).join("");
  const shown = orderFilter === "all" ? orders : orders.filter((o) => o.status === orderFilter);
  $("order-list").innerHTML = shown.length ? shown.map(orderCard).join("") : '<p class="muted">No orders here yet.</p>';
}
function renderSupplierQueue() {
  const queue = (data.orders || []).filter((o) => o.supplierOrderId && !o.supplierPaidAt && o.status !== "cancelled");
  const total = queue.reduce((sum, o) => sum + supplierCost(o), 0);
  $("supplier-queue").innerHTML = queue.length
    ? `<p><b>${queue.length} orders · ${money(total)} to pay</b></p>` + queue.map(orderCard).join("")
    : '<p class="muted">Nothing to pay. All placed supplier orders are marked paid.</p>';
}

async function act(fn, doneText) {
  try { await fn(); await load(); notice(doneText); }
  catch (e) { notice(e.message); }
}

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  password = $("password").value;
  $("login-btn").disabled = true;
  try {
    await load();
    $("login").hidden = true;
    $("app").hidden = false;
    $("password").value = "";
  } catch (err) {
    password = "";
    const el = $("login-error");
    el.textContent = err.message === "Unauthorized"
      ? "Wrong password, or admin password is not set on the store yet."
      : err.message;
    el.hidden = false;
  } finally { $("login-btn").disabled = false; }
});
$("logout").addEventListener("click", () => location.reload());
$("refresh").addEventListener("click", () => act(async () => {}, "Refreshed."));

$("search-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("search-q").value.trim();
  $("product-results").innerHTML = '<p class="muted">Searching…</p>';
  try {
    const r = await post({ action: "searchProducts", q });
    lastSearch = r.products || [];
    $("product-results").innerHTML = lastSearch.length
      ? lastSearch.map((p) => productCard(p, false)).join("")
      : '<p class="muted">No products found.</p>';
  } catch (err) { notice(err.message); }
});

$("settings-form").addEventListener("submit", (e) => {
  e.preventDefault();
  act(() => post({
    action: "saveSettings",
    marginLowPercent: Number($("set-margin-low").value),
    marginMidPercent: Number($("set-margin-mid").value),
    marginHighPercent: Number($("set-margin-high").value),
    paymentFeePercent: Number($("set-fee").value),
    freightBufferPercent: Number($("set-freight-pct").value),
    freightMinCents: Math.round(Number($("set-freight-min").value) * 100),
    freightMaxCents: Math.round(Number($("set-freight-max").value) * 100),
    minRating: Number($("set-rating").value),
    maxPriceCents: Math.round(Number($("set-maxprice").value) * 100),
    autoPlaceSupplierOrder: $("set-auto-place").checked,
    autoTrackingSync: $("set-auto-track").checked,
  }), "Settings saved.");
});
$("sync-categories").addEventListener("click", () =>
  act(async () => {
    const r = await post({ action: "syncCategories" });
    notice("Categories now " + (r.sync?.categoriesTotal ?? r.batch?.total ?? "?") +
      " (+" + (r.batch?.added || 0) + " this batch, " +
      (r.sync?.pendingExpand ?? "?") + " pending).");
  }, ""));
$("sync-tracking").addEventListener("click", () =>
  act(async () => {
    const r = await post({ action: "syncAllTracking" });
    notice(`Tracking synced ${r.synced}/${r.checked}.`);
  }, ""));

document.addEventListener("click", (e) => {
  const pin = e.target.closest("[data-pin]");
  if (pin) {
    const p = lastSearch.find((x) => x.id === pin.dataset.pin);
    if (p) act(() => post({ action: "pinProduct", product: p }), "Pinned to homepage.");
    return;
  }
  const unpin = e.target.closest("[data-unpin]");
  if (unpin) { act(() => post({ action: "unpinProduct", id: unpin.dataset.unpin }), "Unpinned."); return; }
  const filter = e.target.closest("[data-filter]");
  if (filter) { orderFilter = filter.dataset.filter; renderOrders(); return; }
  const actionBtn = e.target.closest("[data-action]");
  if (actionBtn) {
    const { action, id } = actionBtn.dataset;
    if (action === "placeSupplierOrder" &&
        !confirm("Place supplier order now? It will be created unpaid — supplier payment stays manual / auto-pay.")) return;
    if (action === "refundNote") {
      const note = prompt("Refund note (refund itself happens in the payment gateway):");
      if (note === null) return;
      act(() => post({ action, id, note }), "Refund note saved.");
      return;
    }
    act(() => post({ action, id }), "Done.");
    return;
  }
  const head = e.target.closest("[data-toggle]");
  if (head) {
    const detail = $("detail-" + head.dataset.toggle);
    if (detail) detail.hidden = !detail.hidden;
  }
});
document.addEventListener("change", (e) => {
  const sel = e.target.closest("[data-status]");
  if (sel) act(() => post({ action: "orderStatus", id: sel.dataset.status, status: sel.value }), "Status updated.");
});

// Customer questions: jawab yahan, product page par dikhega.
function renderQuestions() {
  const el = $("questions-list");
  if (!el) return;
  const list = data.questions || [];
  el.innerHTML = list.length ? list.map((q) => `
    <div class="order">
      <p><b>Q:</b> ${esc(q.question)} <span class="muted">— ${esc(q.name)} · product ${esc(q.productId)}</span></p>
      ${q.answer
        ? `<p class="muted"><b>Your answer:</b> ${esc(q.answer)}</p>`
        : `<form data-answer="${esc(q.id)}" style="display:flex;gap:8px;margin-top:8px">
             <input required placeholder="Write your answer…" style="flex:1">
             <button type="submit">Answer</button>
           </form>`}
    </div>`).join("")
    : '<p class="muted">No questions yet.</p>';
  el.querySelectorAll("form[data-answer]").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const answer = form.querySelector("input").value.trim();
      if (!answer) return;
      try {
        await post({ action: "answerQuestion", id: form.dataset.answer, answer });
        notice("Answer published on the product page.");
        await load();
      } catch (err) { notice(err.message); }
    });
  });
}
