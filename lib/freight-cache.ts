import { getD1Raw } from "./orders";

// Asal freight (delivery fee) cache: product + mulk ke hisaab se.
// Supplier se asal freight query mehngi hai, is liye jo jawab mile wo
// D1 mein save rehta hai (7 din) — free delivery tag aur pricing dono
// isi asal data se chalte hain, andaze se kabhi nahi.
// freightCents 0 = supplier is mulk ke liye asal free shipping deta hai.
export type FreightRecord = {
  productId: string; country: string; freightCents: number;
  service?: string; minDays?: number | null; maxDays?: number | null;
  source: string; checkedAt: number;
};
export const FREIGHT_TTL_MS = 24 * 3600_000; // 1 din: delivery fee fresh rahe, checkout par phir bhi recheck
const mem = new Map<string, FreightRecord>();
const keyOf = (pid: string, country: string) => `${pid}|${country}`;
let tableReady: Promise<boolean> | null = null;

async function db() {
  const d = await getD1Raw().catch(() => null);
  if (!d) return null;
  if (!tableReady) tableReady = (async () => {
    try {
      await d.prepare(`CREATE TABLE IF NOT EXISTS freight_cache (
        product_id TEXT NOT NULL, country TEXT NOT NULL,
        freight_cents INTEGER NOT NULL, service TEXT,
        min_days INTEGER, max_days INTEGER, source TEXT,
        checked_at INTEGER NOT NULL,
        PRIMARY KEY (product_id, country))`).run();
      return true;
    } catch { tableReady = null; return false; }
  })();
  return (await tableReady) ? d : null;
}

export async function getFreight(productId: string, country: string):
  Promise<FreightRecord | null> {
  const m = mem.get(keyOf(productId, country));
  if (m && Date.now() - m.checkedAt < FREIGHT_TTL_MS) return m;
  const d = await db(); if (!d) return m || null;
  try {
    const r = await d.prepare(
      `SELECT * FROM freight_cache WHERE product_id=? AND country=?`)
      .bind(productId, country).first();
    if (!r) return null;
    const rec: FreightRecord = { productId, country,
      freightCents: Number(r.freight_cents), service: r.service || undefined,
      minDays: r.min_days ?? null, maxDays: r.max_days ?? null,
      source: r.source || "freight-query", checkedAt: Number(r.checked_at) };
    mem.set(keyOf(productId, country), rec);
    return Date.now() - rec.checkedAt < FREIGHT_TTL_MS ? rec : null;
  } catch { return m || null; }
}

// List page ke liye batch read: ek hi query mein saare products ka
// asal freight (jo cache mein ho), taake tag/qeemat asal data se hon
// aur har product par alag supplier call na lage.
export async function getFreightBatch(productIds: string[], country: string):
  Promise<Map<string, FreightRecord>> {
  const out = new Map<string, FreightRecord>();
  const ids = [...new Set(productIds.filter(Boolean))].slice(0, 100);
  const missing: string[] = [];
  for (const id of ids) {
    const m = mem.get(keyOf(id, country));
    if (m && Date.now() - m.checkedAt < FREIGHT_TTL_MS) out.set(id, m);
    else missing.push(id);
  }
  if (!missing.length) return out;
  const d = await db(); if (!d) return out;
  try {
    const marks = missing.map(() => "?").join(",");
    const rows = await d.prepare(
      `SELECT * FROM freight_cache WHERE country=? AND product_id IN (${marks})`)
      .bind(country, ...missing).all();
    for (const r of rows?.results || []) {
      const rec: FreightRecord = { productId: String(r.product_id), country,
        freightCents: Number(r.freight_cents), service: r.service || undefined,
        minDays: r.min_days ?? null, maxDays: r.max_days ?? null,
        source: r.source || "freight-query", checkedAt: Number(r.checked_at) };
      if (Date.now() - rec.checkedAt < FREIGHT_TTL_MS) {
        out.set(rec.productId, rec);
        mem.set(keyOf(rec.productId, country), rec);
      }
    }
  } catch { /* cache fail = tag nahi, jhoot nahi */ }
  return out;
}

export async function saveFreight(rec: FreightRecord): Promise<void> {
  mem.set(keyOf(rec.productId, rec.country), rec);
  const d = await db(); if (!d) return;
  try {
    await d.prepare(`INSERT INTO freight_cache
      (product_id,country,freight_cents,service,min_days,max_days,source,checked_at)
      VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(product_id,country) DO UPDATE SET
      freight_cents=excluded.freight_cents, service=excluded.service,
      min_days=excluded.min_days, max_days=excluded.max_days,
      source=excluded.source, checked_at=excluded.checked_at`)
      .bind(rec.productId, rec.country, Math.max(0, Math.round(rec.freightCents)),
        rec.service || null, rec.minDays ?? null, rec.maxDays ?? null,
        rec.source, rec.checkedAt).run();
  } catch { /* memory cache phir bhi hai */ }
}
