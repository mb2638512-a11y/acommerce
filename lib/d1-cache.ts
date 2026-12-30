// D1 shared cache sirf public GET list/home ke liye.
// workers.dev par caches.default persist nahi hota, is liye jawab D1 table
// api_cache mein rakha jata hai — har isolate/visitor ko wahi milta hai.
// 30s fresh, 3 minute tak stale foran + fresh peeche waitUntil se; us se purana synchronous fresh.
// Khaali/error jawab cache nahi hota. Detail/admin/checkout/order yahan
// kabhi nahi aate. D1 fail ho to seedha producer (supplier) fallback.
// Qeemat cache mein purani ho sakti hai; order par server live verify karta hai.
import { getD1Raw } from "./orders";
import { countryFromRequest } from "./countries";

type Produced = { body: unknown; status?: number; cacheable?: boolean };

const CLIENT_HEADERS = {
  "Cache-Control": "public, max-age=15, s-maxage=60, stale-while-revalidate=180",
  "Content-Type": "application/json",
};
const FRESH_MS = 30_000; // is se naya: D1-HIT, refresh bhi nahi
// Cached umar jo bhi ho FORAN + fresh peeche (30s baad refresh): supplier ka synchronous intezar kabhi nahi; order par rate live verify hota hai
const MAX_JSON_BYTES = 262_144;

let tableReady: Promise<boolean> | null = null;
async function ensureTable(db: any): Promise<boolean> {
  if (!tableReady) {
    tableReady = (async () => {
      try {
        const stmts = [
          db.prepare(`CREATE TABLE IF NOT EXISTS api_cache (
            key TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at INTEGER NOT NULL)`),
          db.prepare("CREATE INDEX IF NOT EXISTS api_cache_updated_idx ON api_cache(updated_at)"),
        ];
        if (db.batch) await db.batch(stmts); else for (const st of stmts) await st.run();
        return true;
      } catch { tableReady = null; return false; }
    })();
  }
  return tableReady;
}

async function waitUntil(p: Promise<unknown>) {
  try {
    const mod = await import("@opennextjs/cloudflare").catch(() => null);
    const ctx = (mod as any)?.getCloudflareContext?.()?.ctx;
    if (ctx?.waitUntil) { ctx.waitUntil(p.catch(() => {})); return; }
  } catch {}
  p.catch(() => {}); // local/fallback: peeche chalao, jawab mat roko
}

// Ek hi matlab wale URL ek hi key: params sort, khaali/default hatao.
// Frontend har param bhejta hai (q=&sort=featured&offset=0...) — default
// hatane se cron warm ki key aur asal user call ki key ek ho jati hai.
const DEFAULTS: Record<string, string> = {
  q: "", category: "", categoryId: "", sort: "featured", country: "PK",
  maxPrice: "0", minPrice: "0", minRating: "0", minDiscount: "0", maxDiscount: "0", offset: "0",
};
export function cacheKey(req: Request): string {
  const u = new URL(req.url);
  // Mulk cache key ka hissa hai: ek mulk ki qeemat/offer doosre mulk ko
  // kabhi nahi milegi. Mulk backend cf-ipcountry se khud pehchanta hai
  // (countryFromRequest), is liye key hamesha asal mulk ki banti hai.
  u.searchParams.set("country", countryFromRequest(req));
  const params = [...u.searchParams.entries()]
    .filter(([k, v]) => v !== "" && DEFAULTS[k] !== v)
    .sort(([a], [b]) => a.localeCompare(b));
  const qs = new URLSearchParams(params).toString();
  // v4: currency guard se gir kar 1-2 products walay khaali page cache
  // se saaf (v3 mein PKR row ajnabi samajh kar gir jati thi) — nayi
  // key, purana khaali jawab kabhi nahi.
  return `v9:${u.pathname}${qs ? `?${qs}` : ""}`;
}

// Cron warm: umar jo bhi ho, fresh la kar D1 mein save karo.
export async function warmCache(
  urlPath: string,
  produce: () => Promise<Produced>,
): Promise<boolean> {
  const key = cacheKey(new Request(`http://museshop.local${urlPath}`));
  try {
    const produced = await produceOnce(key, produce);
    if (produced.cacheable === false || (produced.status ?? 200) !== 200) return false;
    let db: any = null;
    try { db = await getD1Raw(); if (db && !(await ensureTable(db))) db = null; } catch { db = null; }
    await store(db, key, produced);
    lastRefresh.set(key, Date.now());
    return true;
  } catch { return false; }
}

// Isolate memory: D1 se aaya jawab 60s yahin se, D1 query bhi nahi.
const memory = new Map<string, { at: number; json: string }>();
const inflight = new Map<string, Promise<Produced>>();
const lastRefresh = new Map<string, number>();

function remember(key: string, at: number, json: string) {
  if (memory.size > 100) memory.clear();
  memory.set(key, { at, json });
}

// Wapas short error code ya null — live debug header ke liye, secret kabhi nahi.
async function store(db: any, key: string, produced: Produced): Promise<string | null> {
  // Khaali list KABHI save nahi (2026-12-30 smartphone bug): supplier
  // hiccup ka khaali jawab tombstone ban kar asal search ko khaali
  // dikhata tha. Khaali aaye to agli call fresh try karegi.
  const emptyList = Array.isArray((produced.body as any)?.products) &&
    (produced.body as any).products.length === 0;
  if (emptyList) return "empty-not-cached";
  if (produced.cacheable === false) return "not-cacheable";
  if ((produced.status ?? 200) !== 200) return "bad-status";
  const json = JSON.stringify(produced.body);
  if (!json || json.length > MAX_JSON_BYTES) return "too-big";
  const now = Date.now();
  remember(key, now, json);
  if (!db) return "no-binding";
  try {
    await db.prepare(
      "INSERT INTO api_cache (key,json,updated_at) VALUES (?,?,?) " +
      "ON CONFLICT(key) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at")
      .bind(key, json, now).run();
    // Kabhi kabhar purani rows saaf, table phoolay nahi.
    if (Math.random() < 0.05)
      await db.prepare("DELETE FROM api_cache WHERE updated_at < ?")
        .bind(now - 86_400_000).run().catch(() => {});
    return null;
  } catch { return "store-fail"; /* cache fail ho to store band nahi hona chahiye */ }
}

function produceOnce(key: string, produce: () => Promise<Produced>): Promise<Produced> {
  let p = inflight.get(key);
  if (!p) {
    p = produce().finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

function refreshInBackground(db: any, key: string, produce: () => Promise<Produced>) {
  const now = Date.now();
  if (now - (lastRefresh.get(key) || 0) < FRESH_MS) return;
  lastRefresh.set(key, now);
  void waitUntil(produceOnce(key, produce).then(p => store(db, key, p)));
}

// Seed snapshot: exact key ka cache na ho to usi mulk ke kisi asal
// cached products page (prefer general feed, phir home flash) se pehle
// products FORAN. Supplier ka intezar pehle page par kabhi nahi —
// asal jawab peeche produce ho kar exact key mein save ho jata hai.
async function findSeed(db: any, req: Request): Promise<string | null> {
  try {
    const u = new URL(req.url);
    if (u.pathname !== "/api/products") return null;
    if (Number(u.searchParams.get("offset") || 0) > 0) return null;
    const country = countryFromRequest(req);
    const limit = Math.min(20, Math.max(1, Number(u.searchParams.get("limit") || 10) || 10));
    const rows = await db.prepare(
      "SELECT key, json, updated_at FROM api_cache WHERE key LIKE 'v9:/api/products%' " +
      "OR key LIKE 'v9:/api/home%' ORDER BY updated_at DESC LIMIT 40").all()
      .then((r: any) => r?.results || []).catch(() => []);
    const wantDisc = Number(u.searchParams.get("minDiscount") || 0) > 0;
    const scored = rows.map((row: any) => {
      const k = String(row.key || "");
      const m = k.match(/[?&]country=([A-Z]{2})/);
      const rowCountry = m ? m[1] : "PK"; // default PK key se hata hota hai
      if (rowCountry !== country) return null;
      let score = k.includes("/api/home") ? 3 : 0;
      if (/[?&]q=/.test(k) || /[?&]category=/.test(k)) score += 1; // general feed pehle
      if (wantDisc && !k.includes("minDiscount=")) score += 2;
      return { row, score };
    }).filter(Boolean).sort((a: any, b: any) =>
      a.score - b.score || Number(b.row.updated_at) - Number(a.row.updated_at));
    for (const { row } of scored) {
      try {
        const body = JSON.parse(row.json);
        const products = body.products?.length ? body.products : body.flash;
        if (!products?.length) continue;
        return JSON.stringify({ ...body, products: products.slice(0, limit),
          seed: true, hasMore: true, nextOffset: 0,
          total: body.total || products.length });
      } catch { /* kharab row chhoro */ }
    }
  } catch { /* seed na mile to aam rasta */ }
  return null;
}

function respond(json: string, state: string, status = 200, err?: string | null, startedAt?: number) {
  const headers: Record<string, string> = { ...CLIENT_HEADERS, "x-ms-cache": state };
  // Seed snapshot cache NAHI hota (na browser, na SW): asal jawab aate
  // hi wahi dikhe, seed chipka na rahe.
  if (state === "SEED") { headers["Cache-Control"] = "no-store"; headers["x-ms-seed"] = "1"; }
  if (err) headers["x-ms-cache-error"] = err;
  if (startedAt) headers["x-ms-cache-ms"] = String(Date.now() - startedAt);
  return new Response(json, { status, headers });
}

export async function d1CachedJson(
  req: Request,
  produce: () => Promise<Produced>,
): Promise<Response> {
  const startedAt = Date.now();
  const key = cacheKey(req);
  const now = startedAt;
  let err: string | null = null;

  const mem = memory.get(key);
  if (mem && now - mem.at < FRESH_MS) return respond(mem.json, "D1-HIT", 200, null, startedAt);

  let db: any = null;
  let staleJson: string | null = null;
  try {
    db = await getD1Raw();
    if (!db) err = "no-binding";
    else {
      // Pehle SELECT: table maujood ho to DDL round-trips bilkul nahi.
      // Sirf "no such table" par create karke dobara select.
      const select = () => db.prepare(
        "SELECT json, updated_at FROM api_cache WHERE key = ?").bind(key).first();
      let row: any = null;
      try { row = await select(); }
      catch {
        if (await ensureTable(db)) row = await select().catch(() => null);
        else err = "table-fail";
      }
      if (row?.json) {
        const age = now - Number(row.updated_at || 0);
        // Umar jo bhi ho cached FORAN + fresh peeche: supplier ka
        // synchronous intezar kabhi nahi (slow net par error screen
        // ki asal wajah yahi thi). Order par rate live verify hota hai.
        // Khaali tombstone purana ho to ek dafa synchronous fresh,
        // taake naya product khaali jawab ke peeche na phanse.
        const emptyTomb = row.json.includes('"products":[]');
        if (!emptyTomb || age < FRESH_MS) {
          remember(key, Number(row.updated_at), row.json);
          if (age >= FRESH_MS) refreshInBackground(db, key, produce);
          return respond(row.json, age < FRESH_MS ? "D1-HIT" : "D1-STALE", 200, null, startedAt);
        }
        staleJson = row.json;
      }
    }
  } catch { err = err || "select-fail"; db = db || null; }

  // D1 na mile lekin memory mein jawab ho to wahi foran.
  if (!db && mem) {
    refreshInBackground(null, key, produce);
    return respond(mem.json, "D1-STALE", 200, err, startedAt);
  }
  // Exact cache nahi: seed snapshot foran, asal jawab peeche produce.
  if (db && !staleJson) {
    const seed = await findSeed(db, req);
    if (seed) {
      refreshInBackground(db, key, produce);
      return respond(seed, "SEED", 200, err, startedAt);
    }
  }

  try {
    const produced = await produceOnce(key, produce);
    if (produced.cacheable === false && staleJson)
      return respond(staleJson, "D1-STALE", 200, "not-cacheable", startedAt);
    // MISS par store await karo: supplier ke seconds ke samne ek D1 write
    // sasta hai, aur agli call ka HIT pakka ho jata hai (waitUntil par
    // bharosa nahi — isolate mar jaye to save reh jata tha).
    const storeErr = await store(db, key, produced);
    return respond(JSON.stringify(produced.body), "MISS", produced.status ?? 200,
      storeErr || err, startedAt);
  } catch (e) {
    if (staleJson) return respond(staleJson, "D1-STALE", 200, "produce-fail", startedAt);
    if (mem) return respond(mem.json, "D1-STALE", 200, "produce-fail", startedAt);
    if (db) { const seed = await findSeed(db, req);
      if (seed) return respond(seed, "SEED", 200, "produce-fail", startedAt); }
    throw e;
  }
}
