// AI search samajh + ranking (InfinityRouter, claude-sonnet-5-5).
// Boss ka order: Sonnet HAR search lafz par chale, algorithm bhi AI par.
// Hifazat: asal search ke sath PARALLEL chalta hai (user intezar nahi
// karta), jawab 24 ghantay cache (memory + D1, sab visitors ke liye ek),
// timeout 2.5s, fail ho to aam smart search, chhota jawab (kharcha hadd),
// ek hi query ki do calls kabhi nahi (inflight dedupe). Key sirf backend
// env INFINITYROUTER_API_KEY mein — code/chat/frontend mein kabhi nahi.
// Frontend par AI ka koi zikr nahi.
import { getD1Raw } from "./orders";

const DEFAULT_MODEL = "claude-sonnet-5-5";
const ENDPOINT = "https://infinityrouter.dev/v1/chat/completions";
const TIMEOUT_MS = 2500;
const CACHE_MS = 24 * 60 * 60 * 1000; // jawab 24 ghantay yaad
const FAIL_CACHE_MS = 10 * 60 * 1000; // fail par 10 min dobara call nahi

export function aiSearchEnabled(): boolean {
  return !!process.env.INFINITYROUTER_API_KEY;
}

// --- Cache: memory pehle, phir D1 (isolate mar jaye tab bhi jawab rahe,
// har visitor ko ek hi cached jawab — kharcha sirf pehli dafa) ---
const memory = new Map<string, { value: string; at: number }>();
const inflight = new Map<string, Promise<string | null>>();
let tableReady: Promise<boolean> | null = null;

async function ensureTable(db: any): Promise<boolean> {
  if (!tableReady) {
    tableReady = (async () => {
      try {
        await db.prepare(`CREATE TABLE IF NOT EXISTS ai_cache (
          key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)`).run();
        return true;
      } catch { tableReady = null; return false; }
    })();
  }
  return tableReady;
}

async function cacheGet(key: string): Promise<string | null> {
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  try {
    const db = await getD1Raw();
    if (!db) return null;
    const row = await db.prepare(
      "SELECT value, updated_at FROM ai_cache WHERE key = ?").bind(key).first()
      .catch(async () => (await ensureTable(db))
        ? db.prepare("SELECT value, updated_at FROM ai_cache WHERE key = ?")
            .bind(key).first().catch(() => null)
        : null);
    if (row?.value && Date.now() - Number(row.updated_at || 0) < CACHE_MS) {
      if (memory.size > 1000) memory.clear();
      memory.set(key, { value: String(row.value), at: Number(row.updated_at) });
      return String(row.value);
    }
  } catch { /* cache fail = aam rasta */ }
  return null;
}

async function cacheSet(key: string, value: string) {
  if (memory.size > 1000) memory.clear();
  memory.set(key, { value, at: Date.now() });
  try {
    const db = await getD1Raw();
    if (!db || !(await ensureTable(db))) return;
    await db.prepare(
      "INSERT INTO ai_cache (key,value,updated_at) VALUES (?,?,?) " +
      "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at")
      .bind(key, value, Date.now()).run();
    if (Math.random() < 0.02)
      await db.prepare("DELETE FROM ai_cache WHERE updated_at < ?")
        .bind(Date.now() - CACHE_MS).run().catch(() => {});
  } catch { /* cache fail ho to search band nahi hona chahiye */ }
}

// Ek AI call, cache + dedupe + timeout ke sath. Null = fail/disabled,
// caller aam rasta le. Jawab hamesha chhota rakha jata hai (maxTokens).
async function aiCall(cacheKey: string, system: string, user: string,
  maxTokens: number): Promise<string | null> {
  const key = process.env.INFINITYROUTER_API_KEY;
  if (!key) return null;
  const cached = await cacheGet(cacheKey);
  if (cached != null) return cached || null; // "" = fail yaad hai
  let p = inflight.get(cacheKey);
  if (!p) {
    p = (async () => {
      const model = process.env.INFINITYROUTER_MODEL || DEFAULT_MODEL;
      try {
        const r = await fetch(ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            model, temperature: 0, max_tokens: maxTokens,
            messages: [{ role: "system", content: system },
              { role: "user", content: user }],
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!r.ok) {
          console.warn("[ai-search] upstream fail", { model, status: r.status });
          memory.set(cacheKey, { value: "", at: Date.now() - CACHE_MS + FAIL_CACHE_MS });
          return null;
        }
        const d: any = await r.json().catch(() => null);
        const text = String(d?.choices?.[0]?.message?.content || "").trim().slice(0, 500);
        if (!text) return null;
        console.info("[ai-search] ok", { model, kind: cacheKey.split(":")[0] });
        await cacheSet(cacheKey, text);
        return text;
      } catch (e) {
        console.warn("[ai-search] timeout/network",
          { model, error: String((e as any)?.name || e) });
        memory.set(cacheKey, { value: "", at: Date.now() - CACHE_MS + FAIL_CACHE_MS });
        return null;
      } finally { inflight.delete(cacheKey); }
    })();
    inflight.set(cacheKey, p);
  }
  return p;
}

const cleanKeyword = (s: string) => s.toLowerCase()
  .replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

export type AiUnderstanding = {
  keyword: string; synonyms: string[]; category: string;
};

// HAR query ki samajh: behtar keyword + milte naam + category, ek hi
// chhoti call mein. Caller isay asal search ke sath parallel chalaye.
export async function aiUnderstand(rawQuery: string): Promise<AiUnderstanding | null> {
  const q = String(rawQuery || "").trim().slice(0, 200);
  if (!q || !aiSearchEnabled()) return null;
  const text = await aiCall(`u:${q.toLowerCase()}`,
    "You understand shopping searches (any language, Roman Urdu, " +
    "misspelled, one word or full sentence). Reply in exactly this " +
    "format, nothing else: keyword|synonym1,synonym2,synonym3|category. " +
    "keyword: best short English product keyword for a catalog search, " +
    "1-4 words lowercase, no price words, but KEEP intent attributes " +
    "the shopper asked for (gender, size, color, material, use). " +
    "synonyms: other names shoppers use for the same product, each " +
    "genuinely different wording. category: broad product category, 1-3 words.",
    q, 80);
  if (!text) return null;
  const [kw, syn, cat] = text.split("|").map(s => (s || "").trim());
  const keyword = cleanKeyword(kw || "");
  if (!keyword || keyword.split(" ").length > 6) return null;
  const synonyms = [...new Set((syn || "").split(",").map(cleanKeyword)
    .filter(s => s && s !== keyword))].slice(0, 4);
  return { keyword, synonyms, category: cleanKeyword(cat || "") };
}

// Purana naam barkarar (khaali-result fallback wahi use karta hai).
export async function aiKeyword(rawQuery: string): Promise<string | null> {
  return (await aiUnderstand(rawQuery))?.keyword || null;
}

export type RankItem = {
  id: string; name: string; category?: string;
  rating?: number; soldCount?: number; priceCents?: number;
};

// AI ranking: top products ko query se asal milan ke hisaab se tartib do.
// Sirf pehla page, sirf featured sort, jawab ids ki list — cache 24h
// (query + product ids par), is liye dobara wahi page muft hai.
// Null = aam tartib rakho. Caller race/timeout se intezar hadd rakhe.
export async function aiRerank(query: string, items: RankItem[]):
  Promise<string[] | null> {
  const q = String(query || "").trim().slice(0, 120) || "popular products";
  const top = items.slice(0, 20);
  if (top.length < 4 || !aiSearchEnabled()) return null;
  const list = top.map((p, i) =>
    `${i + 1}. ${String(p.name || "").slice(0, 60)}` +
    (p.category ? ` [${String(p.category).slice(0, 30)}]` : "") +
    (p.rating ? ` ${p.rating}*` : "") +
    (p.soldCount ? ` sold:${p.soldCount}` : "") +
    (p.priceCents ? ` $${(p.priceCents / 100).toFixed(2)}` : "")).join("\n");
  const text = await aiCall(`r2:${q.toLowerCase()}:${top.map(p => p.id).join(",")}`,
    "You rank e-commerce products for a shopper. Reply ONLY with the " +
    "numbers in best-first order, comma separated, every number once. " +
    "Best = closest match to what the shopper wants first, then proven " +
    "quality (rating, sold count) and fair price for what it is. " +
    "Keep variety: do not put near-identical products or one single " +
    "category in a row after the top 3 — mix types so the shopper " +
    "sees real choice. No explanation.",
    `Shopper wants: ${q}\nProducts:\n${list}`, 120);
  if (!text) return null;
  const order = [...new Set((text.match(/\d+/g) || []).map(Number))]
    .filter(n => n >= 1 && n <= top.length);
  if (order.length < Math.ceil(top.length / 2)) return null;
  const ranked = order.map(n => top[n - 1].id);
  for (const p of top) if (!ranked.includes(p.id)) ranked.push(p.id);
  return ranked;
}
