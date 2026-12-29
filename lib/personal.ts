// Retention / personalization — sab local (browser), server par personal
// data kabhi nahi, login nahi chahiye. User ki recent searches, viewed,
// wishlist aur cart ke categories/keywords ko weight milta hai; For You
// feed usi hisaab se banti aur score se sort hoti hai. Fake urgency,
// fake stock, fake review kahin nahi — score sirf asal data par hai.

const STOP = new Set(("the a an and or for with of to in on at by from new hot sale " +
  "pcs pc set pack women men woman man kids unisex fashion style quality premium " +
  "portable mini small large size color colour random choice free shipping").split(" "));

export type Interests = {
  weights: Map<string, number>;
  keyword: string; // sab se mazboot interest — feed/search ke liye
  categories: string[];
};

const tokens = (text: string): string[] =>
  (text || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/)
    .filter(t => t.length >= 3 && !STOP.has(t) && !/^\d+$/.test(t));

function addText(w: Map<string, number>, text: string, weight: number) {
  for (const t of new Set(tokens(text))) w.set(t, (w.get(t) || 0) + weight);
}

const load = (k: string, f: any) => {
  try { return JSON.parse(localStorage.getItem(k) || "null") ?? f; } catch { return f; }
};

export function readInterests(): Interests {
  const w = new Map<string, number>();
  const cats = new Map<string, number>();
  const searches: string[] = load("museshop-recent", []);
  const viewed: any[] = load("ms-recent-viewed", []);
  const wish: any[] = load("ms-wish-items", []);
  const cart: any[] = load("ms-cart", []);
  // Weight: cart sab se mazboot niyat, phir wishlist, search, viewed.
  // Recent pehle: list ke shuru wale ko zyada.
  searches.slice(0, 8).forEach((s, i) => addText(w, s, 6 - i * 0.5));
  viewed.slice(0, 12).forEach((p, i) => {
    addText(w, p?.name || "", 3 - i * 0.15);
    if (p?.category && p.category !== "Museshop") {
      addText(w, p.category, 2);
      cats.set(p.category, (cats.get(p.category) || 0) + 2);
    }
  });
  wish.slice(0, 12).forEach(p => {
    addText(w, p?.name || "", 5);
    if (p?.category && p.category !== "Museshop") {
      addText(w, p.category, 3);
      cats.set(p.category, (cats.get(p.category) || 0) + 3);
    }
  });
  cart.slice(0, 12).forEach(p => addText(w, p?.name || "", 7));

  const top = [...w.entries()].sort((a, b) => b[1] - a[1]);
  // Feed keyword: top 2 terms (search zyada precise, khaali bhi nahi).
  const keyword = top.slice(0, 2).map(([t]) => t).join(" ");
  const categories = [...cats.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  return { weights: w, keyword: top.length && top[0][1] >= 3 ? keyword : "", categories };
}

// Product score: interest match sab se upar, phir asal rating/sold/discount,
// qeemat ka meetha hissa ($2–$30 par halka bonus). Sab asal fields.
export function scoreProduct(p: any, interests: Interests): number {
  let s = 0;
  const nameTokens = new Set(tokens(p?.name || ""));
  const catTokens = new Set(tokens(p?.category || ""));
  for (const t of nameTokens) s += (interests.weights.get(t) || 0) * 2;
  for (const t of catTokens) s += (interests.weights.get(t) || 0) * 3;
  if (p?.category && interests.categories.includes(p.category)) s += 8;
  s += (Number(p?.rating) || 0) * 2; // 0–10
  s += Math.min(8, Math.log10(1 + (Number(p?.soldCount) || 0)) * 1.6);
  const d = p?.compareAtCents > p?.priceCents
    ? Math.round((1 - p.priceCents / p.compareAtCents) * 100) : 0;
  s += Math.min(6, d / 10);
  const dollars = (Number(p?.priceCents) || 0) / 100;
  if (dollars >= 2 && dollars <= 30) s += 2;
  else if (dollars > 100) s -= 2;
  return s;
}

export function sortByScore<T>(products: T[], interests: Interests): T[] {
  if (!interests.weights.size) return products;
  return [...products].sort((a, b) => scoreProduct(b, interests) - scoreProduct(a, interests));
}
