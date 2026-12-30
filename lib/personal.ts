// Retention / personalization — sab local (browser), server par personal
// data kabhi nahi, login nahi chahiye. Interest cart/wishlist/search/
// viewed se seekhta hai, qeemat ki pasand (price band) bhi, aur ranking
// mein diversity hai taake ek hi type/category poori feed na bhar de.
// Naya user (koi interest nahi) popular + quality par rank hota hai.
// Fake urgency/stock/review kahin nahi — score sirf asal data par hai.

const STOP = new Set(("the a an and or for with of to in on at by from new hot sale " +
  "pcs pc set pack women men woman man kids unisex fashion style quality premium " +
  "portable mini small large size color colour random choice free shipping").split(" "));

export type Interests = {
  weights: Map<string, number>;
  keyword: string; // sab se mazboot interest — feed/search ke liye
  categories: string[];
  // Qeemat pasand: cart/wishlist/viewed ki asal qeematon ka weighted
  // median (cents). 0 = abhi seekha nahi (naya user).
  priceMedianCents: number;
  strength: number; // kul signal taqat — kam ho to popular/quality zyada
};

const tokens = (text: string): string[] =>
  (text || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/)
    .filter(t => t.length >= 3 && !STOP.has(t) && !/^\d+$/.test(t));

function addText(w: Map<string, number>, text: string, weight: number) {
  const ts = [...new Set(tokens(text))];
  for (const t of ts) w.set(t, (w.get(t) || 0) + weight);
  // Do-lafz phrase (masalan "wireless earbuds") akele lafz se zyada
  // precise niyat hai — halka extra weight, keyword bhi behtar banta hai.
  for (let i = 0; i + 1 < ts.length; i++) {
    const pair = `${ts[i]} ${ts[i + 1]}`;
    w.set(pair, (w.get(pair) || 0) + weight * 0.6);
  }
}

const load = (k: string, f: any) => {
  try { return JSON.parse(localStorage.getItem(k) || "null") ?? f; } catch { return f; }
};

export function readInterests(): Interests {
  const w = new Map<string, number>();
  const cats = new Map<string, number>();
  const prices: { cents: number; weight: number }[] = [];
  const searches: string[] = load("museshop-recent", []);
  const viewed: any[] = load("ms-recent-viewed", []);
  const wish: any[] = load("ms-wish-items", []);
  const cart: any[] = load("ms-cart", []);
  const saved: any[] = load("ms-saved-later", []);
  const priceOf = (p: any, weight: number) => {
    const c = Number(p?.priceCents) || 0;
    if (c >= 50 && c <= 200_000) prices.push({ cents: c, weight });
  };
  const catOf = (p: any, weight: number) => {
    if (p?.category && p.category !== "Museshop") {
      addText(w, p.category, weight * 0.7);
      cats.set(p.category, (cats.get(p.category) || 0) + weight);
    }
  };
  // Weight: cart sab se mazboot niyat, phir wishlist, saved, search,
  // viewed. Recent pehle: list ke shuru wale ko zyada (recency decay).
  searches.slice(0, 8).forEach((s, i) => addText(w, s, 6 * Math.pow(0.85, i)));
  viewed.slice(0, 16).forEach((p, i) => {
    const decay = Math.pow(0.88, i);
    addText(w, p?.name || "", 3 * decay); catOf(p, 2 * decay); priceOf(p, decay);
  });
  wish.slice(0, 16).forEach(p => {
    addText(w, p?.name || "", 5); catOf(p, 3); priceOf(p, 3);
  });
  saved.slice(0, 12).forEach(p => {
    addText(w, p?.name || "", 4); catOf(p, 2); priceOf(p, 2);
  });
  cart.slice(0, 12).forEach(p => {
    addText(w, p?.name || "", 7); catOf(p, 4); priceOf(p, 5);
  });
  // Ek hi lafz hadd se zyada bhaari na ho (ek purani search feed qabza
  // na kare) — weight cap.
  for (const [t, v] of w) if (v > 18) w.set(t, 18);

  const top = [...w.entries()].sort((a, b) => b[1] - a[1]);
  // Feed keyword: sab se mazboot phrase ho to wahi, warna top 2 lafz.
  const phrase = top.find(([t, v]) => t.includes(" ") && v >= 4)?.[0];
  const keyword = phrase ||
    top.filter(([t]) => !t.includes(" ")).slice(0, 2).map(([t]) => t).join(" ");
  const categories = [...cats.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  // Weighted median qeemat — ek mehnga item band kharab nahi karta.
  let priceMedianCents = 0;
  if (prices.length >= 2) {
    const sorted = [...prices].sort((a, b) => a.cents - b.cents);
    const totalW = sorted.reduce((s, x) => s + x.weight, 0);
    let acc = 0;
    for (const x of sorted) { acc += x.weight; if (acc >= totalW / 2) { priceMedianCents = x.cents; break; } }
  }
  const strength = top.slice(0, 6).reduce((s, [, v]) => s + v, 0);
  return { weights: w, keyword: top.length && top[0][1] >= 3 ? keyword : "",
    categories, priceMedianCents, strength };
}

// Asal quality/popularity score — naya user aur har ranking ki bunyad.
// Rating akela dhoka de sakta hai (5* par 2 sale), is liye sold count
// ke sath mila kar; discount halka bonus, bohat mehnga halki saza.
export function qualityScore(p: any): number {
  const rating = Number(p?.rating) || 0;
  const sold = Number(p?.soldCount) || 0;
  let s = rating * 2.2 + Math.min(9, Math.log10(1 + sold) * 1.8);
  if (rating >= 4.5 && sold >= 100) s += 2; // proven quality
  if (rating > 0 && rating < 3.5) s -= 3;   // kamzor rating neeche
  const d = p?.compareAtCents > p?.priceCents
    ? Math.round((1 - p.priceCents / p.compareAtCents) * 100) : 0;
  s += Math.min(5, d / 12);
  const dollars = (Number(p?.priceCents) || 0) / 100;
  if (dollars >= 2 && dollars <= 30) s += 1.5;
  else if (dollars > 100) s -= 2;
  if (p?.freeDelivery) s += 1;
  return s;
}

// Product score: interest match sab se upar, phir quality, phir seekhi
// hui qeemat band se qareeb honay ka bonus (log scale — 2x farq halka,
// 5x farq wazeh saza, rate kabhi badalta nahi sirf tartib).
export function scoreProduct(p: any, interests: Interests): number {
  let s = qualityScore(p);
  const nameTokens = new Set(tokens(p?.name || ""));
  const catTokens = new Set(tokens(p?.category || ""));
  for (const t of nameTokens) s += (interests.weights.get(t) || 0) * 2;
  for (const t of catTokens) s += (interests.weights.get(t) || 0) * 3;
  const nameLower = ` ${(p?.name || "").toLowerCase()} `;
  for (const [t, v] of interests.weights)
    if (t.includes(" ") && nameLower.includes(t)) s += v * 2.5;
  if (p?.category && interests.categories.includes(p.category)) s += 8;
  const cents = Number(p?.priceCents) || 0;
  if (interests.priceMedianCents > 0 && cents > 0) {
    const ratio = Math.abs(Math.log(cents / interests.priceMedianCents));
    s += ratio < 0.4 ? 4 : ratio < 0.8 ? 2 : ratio > 1.6 ? -4 : ratio > 1.1 ? -2 : 0;
  }
  return s;
}

// Diversity (MMR): greedy chunao — score zyada, lekin jo product pehle
// chune huon se bohat milta ho (wahi category + wahi alfaaz) usay halki
// saza, taake ek hi type poori feed na bhar de. Top 2 hamesha asal
// behtreen (relevance pehle), us ke baad variety.
export function diversify<T>(products: T[], score: (p: T) => number,
  opts?: { keepTop?: number; penalty?: number }): T[] {
  const keepTop = opts?.keepTop ?? 2;
  const penalty = opts?.penalty ?? 6;
  const pool = [...products].map(p => ({ p, s: score(p) }))
    .sort((a, b) => b.s - a.s);
  const picked: typeof pool = [];
  const pickedTokens: Set<string>[] = [];
  const pickedCats: string[] = [];
  while (pool.length) {
    let bestI = 0, bestV = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      let v = pool[i].s;
      if (picked.length >= keepTop) {
        const name = new Set(tokens((pool[i].p as any)?.name || ""));
        const cat = String((pool[i].p as any)?.category || "");
        let sim = 0;
        for (let j = 0; j < picked.length; j++) {
          const other = pickedTokens[j];
          let overlap = 0;
          for (const t of name) if (other.has(t)) overlap++;
          const jac = overlap / Math.max(1, name.size + other.size - overlap);
          sim = Math.max(sim, jac + (cat && cat === pickedCats[j] ? 0.35 : 0));
        }
        v -= penalty * sim;
      }
      if (v > bestV) { bestV = v; bestI = i; }
    }
    const [chosen] = pool.splice(bestI, 1);
    picked.push(chosen);
    pickedTokens.push(new Set(tokens((chosen.p as any)?.name || "")));
    pickedCats.push(String((chosen.p as any)?.category || ""));
  }
  return picked.map(x => x.p);
}

export function sortByScore<T>(products: T[], interests: Interests): T[] {
  if (!products.length) return products;
  // Naya user: interest nahi — popular + quality + diversity.
  if (!interests.weights.size)
    return diversify(products, p => qualityScore(p));
  return diversify(products, p => scoreProduct(p, interests));
}
