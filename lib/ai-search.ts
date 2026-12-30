// Optional AI search samajh (InfinityRouter, claude-sonnet-5-5).
// Sirf tab chalta hai jab backend env mein INFINITYROUTER_API_KEY ho AUR
// query mushkil ho (lib/search-smart.ts hard=true). Model env
// INFINITYROUTER_MODEL se badal sakta hai. Key code/chat/frontend mein
// kabhi nahi — sirf Cloudflare secret. Timeout chhota, fail ho to aam
// smart search hi chalti hai, user ko kabhi intezar/error nahi.
// Frontend par AI ka koi zikr nahi.

const DEFAULT_MODEL = "claude-sonnet-5-5";
const ENDPOINT = "https://infinityrouter.dev/v1/chat/completions";
const TIMEOUT_MS = 2500;
const cache = new Map<string, { keyword: string; at: number }>();
const CACHE_MS = 60 * 60 * 1000; // ek query ka jawab 1 ghanta yaad

export function aiSearchEnabled(): boolean {
  return !!process.env.INFINITYROUTER_API_KEY;
}

// Mushkil jumla -> supplier keyword. Null matlab AI nahi chala / fail —
// caller aam keyword use kare.
export async function aiKeyword(rawQuery: string): Promise<string | null> {
  const key = process.env.INFINITYROUTER_API_KEY;
  const model = process.env.INFINITYROUTER_MODEL || DEFAULT_MODEL;
  const q = String(rawQuery || "").trim().slice(0, 200);
  if (!key || !q) { console.info("[ai-search] skipped", { enabled: !!key }); return null; }
  const hit = cache.get(q.toLowerCase());
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.keyword;
  try {
    const r = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 60,
        messages: [
          {
            role: "system",
            content:
              "You convert a shopping search query (may be Roman Urdu, " +
              "misspelled, or a full sentence) into a short English " +
              "product keyword for an e-commerce catalog search. Reply " +
              "with ONLY the keyword, 2-5 words, lowercase, no quotes, " +
              "no explanation, no price words.",
          },
          { role: "user", content: q },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!r.ok) { console.warn("[ai-search] upstream fail", { model, status: r.status }); return null; }
    const d: any = await r.json().catch(() => null);
    const text = String(d?.choices?.[0]?.message?.content || "")
      .toLowerCase().replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ")
      .trim().slice(0, 80);
    if (!text || text.split(" ").length > 6) { console.warn("[ai-search] bad reply", { model }); return null; }
    if (cache.size > 500) cache.clear();
    console.info("[ai-search] ok", { model, keyword: text });
    cache.set(q.toLowerCase(), { keyword: text, at: Date.now() });
    return text;
  } catch (e) {
    console.warn("[ai-search] timeout/network", { model, error: String((e as any)?.name || e) });
    return null; // timeout/network: aam search chalegi
  }
}
