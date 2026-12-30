import { readDB, writeDB, type Order } from "./db";

// Orders ki persistent storage: Cloudflare D1 (binding DB, wrangler.jsonc).
// Local dev / D1 na ho to file fallback (data/db.json) — checkout kabhi crash nahi.
// Table pehli use par khud ban jata hai (CREATE TABLE IF NOT EXISTS).

type D1 = { prepare(sql: string): any; batch?: (stmts: any[]) => Promise<any> };
let d1Binding: D1 | null = null;
let ordersTableReady: Promise<boolean> | null = null;

// Sirf binding, koi DDL nahi — cache hot path isay use karta hai.
// Null cache nahi hota: pehli call context ke baghair ho jaye to agli
// call dobara try kare, warna poora isolate hamesha MISS rehta.
export async function getD1Raw(): Promise<D1 | null> {
  if (d1Binding) return d1Binding;
  try {
    const mod = await import("@opennextjs/cloudflare");
    const db = mod.getCloudflareContext()?.env?.DB;
    if (!db?.prepare) return null;
    d1Binding = db as D1;
    return d1Binding;
  } catch { return null; }
}

export async function getD1(): Promise<D1 | null> {
  const db = await getD1Raw();
  if (!db) return null;
  if (!ordersTableReady) ordersTableReady = (async () => {
    try {
      const stmts = [db.prepare(`CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY, items TEXT NOT NULL, total_cents INTEGER NOT NULL,
        payment TEXT NOT NULL, status TEXT NOT NULL, name TEXT NOT NULL,
        phone TEXT NOT NULL, address TEXT NOT NULL, city TEXT, country TEXT,
        coupon TEXT, supplier_order_id TEXT, tracking_number TEXT,
        tracking_status TEXT, freight_cents INTEGER, created_at TEXT NOT NULL)`)];
      // Migration-safe columns: batch mein ek fail ho to alag try neeche.
      if (db.batch) { try { await db.batch(stmts); } catch { await stmts[0].run(); } }
      else await stmts[0].run();
      for (const col of ["paid_at TEXT", "admin_note TEXT", "supplier_paid_at TEXT", "note TEXT", "subtotal_cents INTEGER", "discount_cents INTEGER", "delivery_fee_cents INTEGER", "gift INTEGER", "gift_recipient TEXT", "gift_message TEXT", "gift_hide_prices INTEGER"]) {
        try { await db.prepare(`ALTER TABLE orders ADD COLUMN ${col}`).run(); } catch { /* column already hai */ }
      }
      return true;
    } catch { ordersTableReady = null; return false; }
  })();
  return (await ordersTableReady) ? db : null;
}

const rowToOrder = (r: any): Order => ({
  id: r.id, items: JSON.parse(r.items || "[]"), totalCents: r.total_cents,
  payment: r.payment, status: r.status, name: r.name, phone: r.phone,
  address: r.address, city: r.city || "", country: r.country || "PK",
  coupon: r.coupon || undefined, note: r.note || undefined, gift: !!r.gift, giftRecipient: r.gift_recipient || undefined, giftMessage: r.gift_message || undefined, giftHidePrices: !!r.gift_hide_prices, supplierOrderId: r.supplier_order_id || undefined,
  trackingNumber: r.tracking_number || undefined,
  trackingStatus: r.tracking_status || undefined,
  freightCents: r.freight_cents ?? undefined,
  subtotalCents: r.subtotal_cents ?? undefined, discountCents: r.discount_cents ?? undefined,
  deliveryFeeCents: r.delivery_fee_cents ?? r.freight_cents ?? undefined,
  paidAt: r.paid_at || undefined, adminNote: r.admin_note || undefined,
  supplierPaidAt: r.supplier_paid_at || undefined,
  createdAt: r.created_at,
});

export async function saveOrder(order: Order): Promise<"d1" | "file"> {
  const db = await getD1();
  if (db) {
    try {
      await db.prepare(`INSERT INTO orders (id,items,total_cents,payment,status,name,phone,address,city,country,coupon,note,supplier_order_id,tracking_number,tracking_status,freight_cents,paid_at,admin_note,created_at,subtotal_cents,discount_cents,delivery_fee_cents,gift,gift_recipient,gift_message,gift_hide_prices)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(order.id, JSON.stringify(order.items), order.totalCents, order.payment,
          order.status, order.name, order.phone, order.address, order.city,
          order.country || "PK", order.coupon || null, order.note || null, order.supplierOrderId || null,
          order.trackingNumber || null, order.trackingStatus || null,
          order.freightCents ?? null, order.paidAt || null, order.adminNote || null,
          order.createdAt, order.subtotalCents ?? null, order.discountCents ?? null,
          order.deliveryFeeCents ?? null, order.gift ? 1 : 0, order.giftRecipient || null, order.giftMessage || null, order.giftHidePrices ? 1 : 0).run();
      return "d1";
    } catch { /* D1 fail ho to file fallback, order gum nahi hona chahiye */ }
  }
  const file = readDB(); file.orders.unshift(order); writeDB(file);
  return "file";
}

export async function listOrders(limit = 200): Promise<Order[]> {
  const db = await getD1();
  if (db) {
    try {
      const { results } = await db.prepare(
        "SELECT * FROM orders ORDER BY created_at DESC LIMIT ?").bind(limit).all();
      if (results?.length) return results.map(rowToOrder);
    } catch { /* fallback below */ }
  }
  return readDB().orders.slice(0, limit);
}

export async function getOrder(id: string): Promise<Order | null> {
  const db = await getD1();
  if (db) {
    try {
      const row = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first();
      if (row) return rowToOrder(row);
    } catch { /* fallback below */ }
  }
  return readDB().orders.find(o => o.id === id) || null;
}

const COLUMNS: Record<string, string> = {
  status: "status", supplierOrderId: "supplier_order_id",
  trackingNumber: "tracking_number", trackingStatus: "tracking_status",
  freightCents: "freight_cents", paidAt: "paid_at", adminNote: "admin_note",
  supplierPaidAt: "supplier_paid_at", note: "note",
};
export async function updateOrder(id: string, patch: Partial<Order>): Promise<boolean> {
  const entries = Object.entries(patch).filter(([k]) => COLUMNS[k]);
  if (!entries.length) return false;
  const db = await getD1();
  if (db) {
    try {
      const set = entries.map(([k]) => `${COLUMNS[k]} = ?`).join(", ");
      const res = await db.prepare(`UPDATE orders SET ${set} WHERE id = ?`)
        .bind(...entries.map(([, v]) => v ?? null), id).run();
      if (res?.meta?.changes) return true;
    } catch { /* fallback below */ }
  }
  const file = readDB(); const o = file.orders.find(x => x.id === id);
  if (!o) return false;
  Object.assign(o, patch); writeDB(file);
  return true;
}
