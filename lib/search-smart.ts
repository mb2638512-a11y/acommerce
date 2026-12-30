// Museshop smart search samajh — bina AI ke bhi mazboot, AI sirf mushkil
// query par (lib/ai-search.ts, optional). Kaam: Roman Urdu/typo/synonym
// ko supplier keyword banana, qeemat ke alfaaz (sasta, under 1000) ko
// asal price filter banana, category/sort intent pakadna.
// Frontend par is ka koi zikr nahi — user ko sirf behtar results dikhte hain.

export type UnderstoodQuery = {
  keyword: string;          // supplier ko jane wala saaf keyword
  maxPriceUsd?: number;     // "under 1000" / "sasta" se
  minPriceUsd?: number;
  sortHint?: string;        // "sab se sasta" -> price-asc waghera
  categoryHint?: string;    // detect ki hui category (keyword mein shamil)
  suggestions: string[];    // milti julti searches (related)
  hard: boolean;            // mushkil query: AI layer faida de sakta hai
  changed: boolean;         // asal query se kuch badla?
};

// Roman Urdu + aam alfaaz -> supplier English keyword.
const URDU: Record<string, string> = {
  joota: "shoes", jootay: "shoes", jooti: "shoes", chappal: "sandals",
  chapal: "sandals", sandal: "sandals", ghari: "watch", ghadi: "watch",
  kapray: "clothes", kapde: "clothes", kapra: "fabric", qameez: "shirt",
  kameez: "shirt", shalwar: "trousers", pajama: "pajamas", topi: "cap",
  ainak: "sunglasses", aink: "sunglasses", chashma: "glasses",
  basti: "bag", basta: "backpack", thaila: "bag", purse: "handbag",
  khilona: "toy", khilonay: "toys", gudda: "doll", gudia: "doll",
  bacha: "kids", bachay: "kids", baccha: "kids", larka: "boys",
  larki: "girls", larkiyon: "girls", larkon: "boys", bache: "kids", bachon: "kids", mard: "men", aurat: "women", khawateen: "women",
  mardana: "men", zanana: "women", shadi: "wedding", dulhan: "bridal",
  sona: "gold", chandi: "silver", angothi: "ring", angoothi: "ring",
  haar: "necklace", kangan: "bangles", chooriyan: "bangles",
  jhumkay: "earrings", bali: "earrings", kanghi: "hair comb",
  sabun: "soap", shampoo: "shampoo", khushboo: "perfume", attar: "perfume",
  lipstick: "lipstick", mehndi: "henna", surma: "kajal",
  bartan: "kitchenware", degchi: "cooking pot", karahi: "wok",
  chulha: "stove", pankha: "fan", bulb: "led bulb", battiyan: "lights",
  kursii: "chair", kursi: "chair", mez: "table", bistar: "bedding",
  takiya: "pillow", kambal: "blanket", chadar: "bed sheet",
  parda: "curtain", qaleen: "carpet", dari: "rug",
  mobile: "phone", chargar: "charger", taar: "cable", battery: "battery",
  pankhi: "mini fan", garam: "warm", thanda: "cooling",
  sardi: "winter", garmi: "summer", barish: "rain", dhoop: "sun",
  khel: "sports", cricket: "cricket", football: "football",
  safar: "travel", school: "school", daftar: "office", ghar: "home",
  rasoi: "kitchen", ghusal: "bathroom", khana: "kitchen",
  chai: "tea", coffee: "coffee", doodh: "milk",
  wazan: "weight", qad: "height", lambai: "length",
  kala: "black", safed: "white", lal: "red", neela: "blue",
  hara: "green", peela: "yellow", gulabi: "pink", jamni: "purple",
  bhura: "brown", sunehra: "golden", chota: "small", bara: "large",
  bada: "large", naya: "new", purana: "vintage", mazboot: "durable",
  halka: "lightweight", naram: "soft", garamk: "warm",
};
// Synonym: ek cheez ke doosre naam — keyword mein asal naam rakho,
// doosra naam suggestion banta hai.
const SYNONYMS: Record<string, string[]> = {
  shoes: ["sneakers", "running shoes", "sports shoes"],
  sneakers: ["shoes", "running shoes"],
  watch: ["smart watch", "wrist watch"],
  phone: ["smartphone", "mobile phone", "android phone"],
  smartphone: ["mobile phone", "android phone", "phone"],
  mobile: ["smartphone", "mobile phone", "phone"],
  earbuds: ["wireless earbuds", "bluetooth earphones"],
  headphones: ["headset", "earphones"],
  bag: ["handbag", "backpack", "shoulder bag"],
  dress: ["frock", "gown"],
  hoodie: ["sweatshirt", "pullover"],
  jacket: ["coat", "winter jacket"],
  sunglasses: ["shades", "sun glasses"],
  perfume: ["fragrance", "attar"],
  toy: ["kids toy", "plush toy"],
  chair: ["gaming chair", "office chair"],
  lamp: ["led lamp", "table lamp"],
  charger: ["fast charger", "usb charger"],
  cable: ["usb cable", "charging cable"],
  kurta: ["shalwar kameez", "ethnic kurta"],
  makeup: ["cosmetics", "beauty kit"],
  skincare: ["face serum", "moisturizer"],
};
// Category detect: keyword mein ye lafz ho to category rukh saaf karo.
const CATEGORY_HINTS: Record<string, string> = {
  shoes: "shoes", sneakers: "shoes", sandals: "shoes", heels: "shoes",
  watch: "watches", phone: "phones", earbuds: "audio",
  headphones: "audio", speaker: "audio", dress: "women fashion",
  hoodie: "men fashion", kurta: "ethnic wear", toy: "toys",
  bag: "bags", handbag: "bags", backpack: "bags",
  makeup: "beauty", lipstick: "beauty", perfume: "beauty",
  chair: "furniture", lamp: "home decor", kitchen: "kitchen",
  baby: "baby products", kids: "kids fashion", ring: "jewelry",
  necklace: "jewelry", earrings: "jewelry", sunglasses: "accessories",
  cap: "accessories", belt: "accessories", wallet: "accessories",
};
// Typos theek karne ki vocabulary (aam search alfaaz).
const VOCAB = [...new Set([
  ...Object.keys(SYNONYMS), ...Object.keys(CATEGORY_HINTS),
  "shoes", "sneakers", "sandals", "heels", "boots", "watch", "smart",
  "phone", "charger", "cable", "earbuds", "headphones", "speaker",
  "laptop", "tablet", "camera", "keyboard", "mouse", "monitor",
  "dress", "shirt", "t-shirt", "jeans", "pants", "jacket", "hoodie",
  "kurta", "saree", "abaya", "hijab", "bag", "handbag", "backpack",
  "wallet", "belt", "cap", "sunglasses", "perfume", "makeup",
  "lipstick", "skincare", "shampoo", "soap", "toy", "doll", "baby",
  "kids", "men", "women", "boys", "girls", "ring", "necklace",
  "earrings", "bracelet", "kitchen", "chair", "table", "lamp",
  "blanket", "pillow", "curtain", "carpet", "fan", "heater",
  "winter", "summer", "leather", "cotton", "wireless", "bluetooth",
  "electric", "portable", "waterproof", "gaming", "sports",
  "running", "wedding", "bridal", "gold", "silver", "black",
  "white", "red", "blue", "green", "pink",
])];
const SPELL_FIX: Record<string, string> = {
  odies: "hoodies", hoddie: "hoodie", hoodi: "hoodie", shose: "shoes",
  shooes: "shoes", shooe: "shoe", earbud: "earbuds", earpods: "earbuds",
  airpods: "earbuds", headfone: "headphones", headfones: "headphones",
  watche: "watch", watches: "watch", tshirt: "t-shirt", tshirts: "t-shirt",
  mobail: "mobile", mobil: "mobile", fone: "phone", sunglases: "sunglasses",
  sunglass: "sunglasses", jens: "jeans", pent: "pants", chargar: "charger",
  cabel: "cable", blutooth: "bluetooth", wirless: "wireless",
  smartwatche: "smart watch", smartwatch: "smart watch", bagg: "bag",
  dresss: "dress", kurtaas: "kurta", sneekers: "sneakers",
  snikers: "sneakers", perfum: "perfume", lipstik: "lipstick",
  jaket: "jacket", jakit: "jacket", shart: "shirt", pentt: "pants",
};
const STOP = new Set(["the", "a", "an", "for", "with", "and", "or", "of",
  "in", "on", "buy", "online", "price", "pakistan", "sale", "latest",
  "top", "best", "chahiye", "chaiye", "wala", "wali", "walay", "ka",
  "ki", "ke", "mein", "mai", "hai", "ho", "do", "karo", "mujhe",
  "muje", "please", "plz", "dikhao", "show", "want", "need", "get",
  "liye", "jo", "rs", "pkr", "usd", "rupay", "rupees", "tak", "se",
  "kam", "zyada", "wala", "wali", "walay", "bhi", "aur", "ya"]);

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}
function fixTypo(w: string): string {
  if (w.length < 4 || VOCAB.includes(w)) return w;
  let best = "", bestD = 99;
  for (const v of VOCAB) {
    const d = editDistance(w, v);
    if (d < bestD) { bestD = d; best = v; }
  }
  const maxD = w.length >= 7 ? 2 : 1;
  return bestD <= maxD ? best : w;
}

// Qeemat alfaaz: "under 1000", "1000 se kam", "rs 500 tak", "$20 below",
// "sasta" (bina rakam ke sirf sort rukh), "mehnga/premium" (rating rukh).
// Rakam PKR samjhi jati hai jab rs/pkr ho ya rakam >= 100 ho bina $ ke
// (Pakistan ke user aam tor par rupay likhte hain); $/usd ho to dollar.
function parsePrice(raw: string, pkrRate: number | null):
  { rest: string; maxUsd?: number; minUsd?: number; sortHint?: string } {
  let s = ` ${raw.toLowerCase()} `;
  let maxUsd: number | undefined, minUsd: number | undefined, sortHint: string | undefined;
  const toUsd = (n: number, cur: string) =>
    cur === "usd" ? n : (pkrRate && pkrRate > 0 ? n / pkrRate : n / 280);
  {
    const m = s.match(/\b(under|below|less than|upto|up to|within)\s+(\$|rs\.?|pkr|usd)?\s*([\d,]+(?:\.\d+)?)/)
      || s.match(/([\d,]+(?:\.\d+)?)\s*(rs\.?|pkr|usd|dollars?|rupay\w*)?\s*(se kam|se neechay|tak)\b/);
    if (m) {
      const numStr = /^\d/.test(m[1]) ? m[1] : m[3];
      const n = parseFloat(String(numStr).replace(/,/g, ""));
      if (Number.isFinite(n) && n > 0) {
        const cur = /\$|usd|dollar/.test(m[0]) ? "usd" : n >= 100 ? "pkr" : "usd";
        maxUsd = toUsd(n, cur);
        s = s.replace(m[0], " ");
      }
    }
  }
  const mMin = s.match(/\b(above|over|more than|se zyada|se upar)\s+(\$|rs\.?|pkr|usd)?\s*([\d,]+(?:\.\d+)?)/);
  if (mMin) {
    const n = parseFloat(mMin[3].replace(/,/g, ""));
    if (Number.isFinite(n) && n > 0) {
      minUsd = toUsd(n, /\$|usd/.test(mMin[0]) ? "usd" : n >= 100 ? "pkr" : "usd");
      s = s.replace(mMin[0], " ");
    }
  }
  if (/\b(sab se sasta|sasta|sasti|sastay|cheap|cheapest|budget|kam qeemat|kam price)\b/.test(s)) {
    sortHint = "price-asc";
    s = s.replace(/\b(sab se sasta|sasta|sasti|sastay|cheap|cheapest|budget|kam qeemat|kam price)\b/g, " ");
  }
  if (/\b(mehnga|mehngi|premium|luxury|best quality|achi quality|acha wala|achi wali)\b/.test(s)) {
    sortHint = sortHint || "rating";
    s = s.replace(/\b(mehnga|mehngi|premium|luxury|best quality|achi quality|acha wala|achi wali)\b/g, " ");
  }
  if (/\b(naya|nayi|new arrival|latest model)\b/.test(s) && !sortHint) {
    // "naya" keyword mein rehne do (supplier new products deta hai),
    // sirf sort rukh lo.
    sortHint = "new";
  }
  return { rest: s, maxUsd, minUsd, sortHint };
}

export function understandQuery(rawQ: string, pkrRate: number | null = null): UnderstoodQuery {
  const raw = String(rawQ || "").trim().slice(0, 200);
  const price = parsePrice(raw, pkrRate);
  const words = price.rest.toLowerCase().replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let urduHits = 0, unknown = 0;
  for (const w of words) {
    if (STOP.has(w)) continue;
    if (URDU[w]) { urduHits++; out.push(...URDU[w].split(" ")); continue; }
    const fixed = SPELL_FIX[w] || fixTypo(w);
    if (fixed !== w) { out.push(...fixed.split(" ")); continue; }
    if (!VOCAB.includes(w) && w.length >= 4 && !/^\d+$/.test(w)) unknown++;
    out.push(w);
  }
  // Duplicate words hatao, tartib barkarar.
  const keywordWords = [...new Set(out)];
  const keyword = keywordWords.join(" ").trim();
  const categoryHint = keywordWords.map(w => CATEGORY_HINTS[w]).find(Boolean);
  const suggestions: string[] = [];
  for (const w of keywordWords)
    for (const syn of SYNONYMS[w] || [])
      if (!suggestions.includes(syn) && syn !== keyword) suggestions.push(syn);
  if (categoryHint && !suggestions.includes(categoryHint))
    suggestions.push(categoryHint);
  // Mushkil query: lambay jumlay, bohat ajnabi alfaaz, ya keyword khaali
  // reh gaya — AI layer yahin faida deta hai, aam search par nahi.
  const hard = !!raw && (keywordWords.length === 0 || words.length >= 6 ||
    unknown >= 2 || (urduHits >= 2 && words.length >= 4));
  return {
    keyword, maxPriceUsd: price.maxUsd, minPriceUsd: price.minUsd,
    sortHint: price.sortHint, categoryHint,
    suggestions: suggestions.slice(0, 6), hard,
    changed: keyword !== raw.toLowerCase().trim() ||
      price.maxUsd != null || price.minUsd != null || !!price.sortHint,
  };
}

// Suggestions ke liye: likhte hue milti julti searches (recent/trending
// frontend par hain, ye backend ki related list hai).
export function relatedSearches(keyword: string): string[] {
  return understandQuery(keyword).suggestions;
}
