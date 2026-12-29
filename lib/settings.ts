import { readDB, writeDB } from "./db";
import { getD1 } from "./orders";
import { DEFAULT_PRICING, type PricingSettings } from "./pricing";

// Automation settings + featured (pinned) products — D1 primary,
// local dev mein file fallback (data/db.json ke settings/featured fields).
export type StoreSettings = PricingSettings & {
  markupPercent: number;          // legacy (flat markup khatam, sirf purani compatibility)
  autoPlaceSupplierOrder: boolean; // payment confirm par supplier order auto
  autoTrackingSync: boolean;       // customer tracking page par fresh sync
  minRating: number;               // 0 = off
  maxPriceCents: number;           // 0 = off (sell price cap)
};
export const DEFAULT_SETTINGS: StoreSettings = {
  ...DEFAULT_PRICING,
  markupPercent: 25, autoPlaceSupplierOrder: true, autoTrackingSync: true,
  minRating: 0, maxPriceCents: 0,
};
export type FeaturedProduct = {
  id: string; externalId: string; name: string; category: string;
  imageUrl: string; costCents: number; rating: number; soldCount?: number;
  pinnedAt: string;
};

const pct = (v: any, d: number, max = 90) =>
  Math.min(max, Math.max(0, Number.isFinite(Number(v)) && v != null ? Number(v) : d));
const clampSettings = (s: any): StoreSettings => ({
  marginLowPercent: pct(s?.marginLowPercent, DEFAULT_PRICING.marginLowPercent),
  marginMidPercent: pct(s?.marginMidPercent, DEFAULT_PRICING.marginMidPercent),
  marginHighPercent: pct(s?.marginHighPercent, DEFAULT_PRICING.marginHighPercent),
  paymentFeePercent: pct(s?.paymentFeePercent, DEFAULT_PRICING.paymentFeePercent, 30),
  freightBufferPercent: pct(s?.freightBufferPercent, DEFAULT_PRICING.freightBufferPercent, 200),
  freightMinCents: Math.min(100000, Math.max(0, Math.round(Number(s?.freightMinCents ?? DEFAULT_PRICING.freightMinCents) || 0))),
  freightMaxCents: Math.min(1000000, Math.max(0, Math.round(Number(s?.freightMaxCents ?? DEFAULT_PRICING.freightMaxCents) || 0))),
  markupPercent: Math.min(500, Math.max(0, Number(s?.markupPercent ?? 25) || 0)),
  autoPlaceSupplierOrder: s?.autoPlaceSupplierOrder !== false,
  autoTrackingSync: s?.autoTrackingSync !== false,
  minRating: Math.min(5, Math.max(0, Number(s?.minRating) || 0)),
  maxPriceCents: Math.max(0, Math.round(Number(s?.maxPriceCents) || 0)),
});

let cache: { at: number; settings: StoreSettings } | null = null;
let tablesReady: Promise<any> | null = null;
async function tables() {
  if (!tablesReady) tablesReady = tablesInner().then(db => { if (!db) tablesReady = null; return db; });
  return tablesReady;
}
async function tablesInner() {
  const db = await getD1();
  if (!db) return null;
  try {
    await db.prepare(`CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY, value TEXT NOT NULL)`).run();
    await db.prepare(`CREATE TABLE IF NOT EXISTS featured_products (
      id TEXT PRIMARY KEY, external_id TEXT, name TEXT, category TEXT,
      image_url TEXT, cost_cents INTEGER, rating REAL, sold_count INTEGER,
      pinned_at TEXT NOT NULL)`).run();
    return db;
  } catch { return null; }
}

export async function getSettings(): Promise<StoreSettings> {
  if (cache && Date.now() - cache.at < 15_000) return cache.settings;
  let settings: StoreSettings | null = null;
  const db = await tables();
  if (db) {
    try {
      const row = await db.prepare("SELECT value FROM settings WHERE key='store'").first();
      if (row?.value) settings = clampSettings(JSON.parse(row.value));
    } catch { /* file fallback */ }
  }
  if (!settings) {
    const file = readDB() as any;
    settings = clampSettings(file.settings || { markupPercent: file.profitPercent });
  }
  cache = { at: Date.now(), settings };
  return settings;
}

export async function saveSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
  const next = clampSettings({ ...(await getSettings()), ...patch });
  const db = await tables();
  if (db) {
    try {
      await db.prepare(`INSERT INTO settings (key,value) VALUES ('store',?)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value`)
        .bind(JSON.stringify(next)).run();
    } catch { /* file fallback below */ }
  }
  const file = readDB() as any;
  file.settings = next; file.profitPercent = next.markupPercent;
  writeDB(file);
  cache = { at: Date.now(), settings: next };
  return next;
}

export async function listFeatured(): Promise<FeaturedProduct[]> {
  const db = await tables();
  if (db) {
    try {
      const { results } = await db.prepare(
        "SELECT * FROM featured_products ORDER BY pinned_at DESC LIMIT 50").all();
      if (results?.length) return results.map((r: any) => ({
        id: r.id, externalId: r.external_id || "", name: r.name || "",
        category: r.category || "", imageUrl: r.image_url || "",
        costCents: r.cost_cents || 0, rating: r.rating || 0,
        soldCount: r.sold_count ?? undefined, pinnedAt: r.pinned_at,
      }));
    } catch { /* fallback */ }
  }
  return ((readDB() as any).featured || []) as FeaturedProduct[];
}

export async function pinProduct(p: FeaturedProduct): Promise<void> {
  const db = await tables();
  if (db) {
    try {
      await db.prepare(`INSERT INTO featured_products
        (id,external_id,name,category,image_url,cost_cents,rating,sold_count,pinned_at)
        VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        name=excluded.name, category=excluded.category, image_url=excluded.image_url,
        cost_cents=excluded.cost_cents, rating=excluded.rating,
        sold_count=excluded.sold_count, pinned_at=excluded.pinned_at`)
        .bind(p.id, p.externalId, p.name, p.category, p.imageUrl, p.costCents,
          p.rating, p.soldCount ?? null, p.pinnedAt).run();
      return;
    } catch { /* fallback */ }
  }
  const file = readDB() as any;
  file.featured = [p, ...((file.featured || []) as FeaturedProduct[])
    .filter((x: FeaturedProduct) => x.id !== p.id)].slice(0, 50);
  writeDB(file);
}

export async function unpinProduct(id: string): Promise<void> {
  const db = await tables();
  if (db) {
    try { await db.prepare("DELETE FROM featured_products WHERE id=?").bind(id).run(); return; }
    catch { /* fallback */ }
  }
  const file = readDB() as any;
  file.featured = ((file.featured || []) as FeaturedProduct[]).filter(x => x.id !== id);
  writeDB(file);
}

// Coupons — D1 settings table mein persistent (file fallback local dev).
// Pehle coupons sirf file mein thay: Workers par file save nahi hoti thi,
// admin ka add kiya coupon ghayab ho jata tha (live audit 2026-12-30).
export type Coupon = { code: string; percent: number; active: boolean };
const DEFAULT_COUPONS: Coupon[] = [{ code: "WELCOME10", percent: 10, active: true }];
export async function listCoupons(): Promise<Coupon[]> {
  const db = await tables();
  if (db) {
    try {
      const row = await db.prepare("SELECT value FROM settings WHERE key='coupons'").first();
      if (row?.value) {
        const list = JSON.parse(row.value);
        if (Array.isArray(list)) return list.filter((c: any) => c?.code).slice(0, 200);
      }
    } catch { /* fallback */ }
  }
  const file = readDB().coupons;
  return file.length ? file : DEFAULT_COUPONS;
}
export async function addCoupon(code: string, percent: number): Promise<Coupon[]> {
  const clean = code.toUpperCase().slice(0, 40);
  const next = [{ code: clean, percent: Math.min(90, Math.max(1, percent || 10)), active: true },
    ...(await listCoupons()).filter(c => c.code !== clean)].slice(0, 200);
  const db = await tables();
  if (db) {
    try {
      await db.prepare(`INSERT INTO settings (key,value) VALUES ('coupons',?)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value`)
        .bind(JSON.stringify(next)).run();
      return next;
    } catch { /* file fallback */ }
  }
  const file = readDB() as any; file.coupons = next; writeDB(file);
  return next;
}
