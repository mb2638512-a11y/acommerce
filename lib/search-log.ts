import { getD1 } from "./orders";
import { cleanText } from "./db";
import { isHaramText, getAliCategories, ALI_CATEGORIES } from "./catalog";

// Top searches (YouTube jaisay): D1 mein sirf keyword + ginti, koi personal
// data nahi — na IP, na user, na waqt ki tafseel (sirf aakhri din). Jo
// keyword sab se zyada search hua wahi upar. Shuru mein data kam ho to
// asal top categories se trending bharte hain, jhootay number kabhi nahi:
// category walay term ke sath count null rehta hai, UI number nahi dikhati.
export type TopSearch = { term: string; count: number | null };

let tableReady: Promise<any> | null = null;
async function table() {
  if (!tableReady) tableReady = tableInner().then(db => { if (!db) tableReady = null; return db; });
  return tableReady;
}
async function tableInner() {
  const db = await getD1();
  if (!db) return null;
  try {
    await db.prepare(`CREATE TABLE IF NOT EXISTS search_log (
      keyword TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0,
      last_day TEXT NOT NULL)`).run();
    return db;
  } catch { return null; }
}

// Local dev / D1 na ho to memory fallback — process restart par saaf.
const mem = new Map<string, { count: number; lastDay: string }>();

export function normalizeKeyword(raw: string): string {
  const k = cleanText(raw, 80).toLowerCase().replace(/\s+/g, " ").trim();
  if (k.length < 2 || k.length > 60) return "";
  // Personal data log nahi hota: email, link, lamba number (phone/order id).
  if (k.includes("@") || k.includes("http") || k.includes("www.")) return "";
  if (/\d{7,}/.test(k.replace(/[\s-]/g, ""))) return "";
  if (!/[a-z]/.test(k)) return "";
  if (isHaramText(k)) return "";
  return k;
}

export async function logSearch(raw: string) {
  const keyword = normalizeKeyword(raw);
  if (!keyword) return;
  const day = new Date().toISOString().slice(0, 10);
  const db = await table();
  if (db) {
    try {
      await db.prepare(`INSERT INTO search_log (keyword,count,last_day) VALUES (?,1,?)
        ON CONFLICT(keyword) DO UPDATE SET count=count+1, last_day=excluded.last_day`)
        .bind(keyword, day).run();
      // Kabhi kabhi purani safai: 90 din se puranay keyword hata do.
      if (Math.random() < 0.02) {
        const cut = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
        await db.prepare("DELETE FROM search_log WHERE last_day<?").bind(cut).run();
      }
      return;
    } catch { /* memory fallback */ }
  }
  const cur = mem.get(keyword);
  mem.set(keyword, { count: (cur?.count || 0) + 1, lastDay: day });
}

async function realTop(limit: number): Promise<TopSearch[]> {
  const db = await table();
  if (db) {
    try {
      // Pichhle 30 din walay pehle; kam hon to saaray asal log se bharo.
      const cut = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
      let { results } = await db.prepare(
        "SELECT keyword,count FROM search_log WHERE last_day>=? ORDER BY count DESC,last_day DESC LIMIT ?")
        .bind(cut, limit).all();
      if (!results || results.length < Math.min(5, limit)) {
        const all = await db.prepare(
          "SELECT keyword,count FROM search_log ORDER BY count DESC,last_day DESC LIMIT ?")
          .bind(limit).all();
        if (all.results?.length) results = all.results;
      }
      if (results?.length)
        return results.map((r: any) => ({ term: String(r.keyword), count: Number(r.count) || 0 }));
    } catch { /* memory fallback */ }
  }
  return [...mem.entries()]
    .sort((a, b) => b[1].count - a[1].count || b[1].lastDay.localeCompare(a[1].lastDay))
    .slice(0, limit).map(([term, v]) => ({ term, count: v.count }));
}

// Asal top searches + kami asal top categories se (count null = number nahi).
export async function topSearches(limit = 10): Promise<TopSearch[]> {
  const top = await realTop(limit);
  if (top.length >= limit) return top;
  const seen = new Set(top.map(t => t.term.toLowerCase()));
  let cats: string[] = [];
  try {
    const res = await getAliCategories(0);
    const seenCat = new Set<string>();
    cats = (res.categories || [])
      .filter(c => c.parentId === "0" || c.parentId === "")
      .map(c => String(c.name || "").trim())
      .filter(n => { const k = n.toLowerCase(); if (!n || seenCat.has(k)) return false; seenCat.add(k); return true; });
  } catch { /* neeche wali asal category list */ }
  if (!cats.length) cats = [...ALI_CATEGORIES];
  for (const name of cats) {
    if (top.length >= limit) break;
    const term = name.toLowerCase();
    if (seen.has(term) || isHaramText(term)) continue;
    seen.add(term);
    top.push({ term, count: null });
  }
  return top;
}
