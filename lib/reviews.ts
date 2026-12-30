import { getD1, getOrder } from "./orders";
import { readDB, writeDB, cleanText } from "./db";

// Asal likhe hue reviews hi — koi fake review text kabhi nahi banta.
// D1 table product_reviews, local/file fallback db.json. Verified
// purchase sirf tab jab diya gaya Order ID asal order se mile aur us
// order mein yehi product ho; warna badge nahi lagta.
export type Review = { id: string; productId: string; name: string;
  stars: number; text: string; createdAt: string;
  helpful: number; verified: boolean };

let tableReady: Promise<any> | null = null;
async function table() {
  if (!tableReady) tableReady = tableInner().then(db => {
    if (!db) tableReady = null; return db; });
  return tableReady;
}
async function tableInner() {
  const db = await getD1();
  if (!db) return null;
  try {
    await db.prepare(`CREATE TABLE IF NOT EXISTS product_reviews (
      id TEXT PRIMARY KEY, product_id TEXT NOT NULL, name TEXT NOT NULL,
      stars INTEGER NOT NULL, text TEXT NOT NULL, helpful INTEGER DEFAULT 0,
      verified INTEGER DEFAULT 0, created_at TEXT NOT NULL)`).run();
    return db;
  } catch { return null; }
}
const rowR = (r: any): Review => ({ id: r.id, productId: r.product_id,
  name: r.name, stars: r.stars, text: r.text,
  helpful: r.helpful || 0, verified: !!r.verified,
  createdAt: r.created_at });

function fileAll(): Review[] {
  const db: any = readDB();
  return (Array.isArray(db.reviews) ? db.reviews : []).map((r: any, i: number) => ({
    id: r.id || `legacy-${i}`, productId: r.productId, name: r.name,
    stars: r.stars, text: r.text, createdAt: r.createdAt || "",
    helpful: r.helpful || 0, verified: !!r.verified }));
}
function fileSave(list: Review[]) {
  const db: any = readDB(); db.reviews = list.slice(0, 5000); writeDB(db);
}

export async function listReviews(productId: string): Promise<Review[]> {
  const db = await table();
  if (db) {
    try {
      const { results } = await db.prepare(
        `SELECT * FROM product_reviews WHERE product_id=?
         ORDER BY helpful DESC, created_at DESC LIMIT 100`)
        .bind(productId).all();
      if (results?.length) return results.map(rowR);
      return [];
    } catch { /* fallback */ }
  }
  return fileAll().filter(r => r.productId === productId)
    .sort((a, b) => b.helpful - a.helpful ||
      String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 100);
}

export function reviewSummary(reviews: Review[]) {
  const count = reviews.length;
  const average = count
    ? Math.round(reviews.reduce((s, r) => s + r.stars, 0) / count * 10) / 10 : 0;
  const distribution = [5, 4, 3, 2, 1].map(stars => ({
    stars, count: reviews.filter(r => r.stars === stars).length }));
  return { count, average, distribution,
    verifiedCount: reviews.filter(r => r.verified).length };
}

export async function addReview(input: any): Promise<Review | null> {
  const productId = cleanText(input?.productId, 120);
  const text = cleanText(input?.text, 800);
  if (!productId || text.length < 3) return null;
  if (/https?:\/\/|www\./i.test(text)) return null;
  let verified = false;
  const orderId = cleanText(input?.orderId, 40).toUpperCase();
  if (orderId) {
    const order = await getOrder(orderId).catch(() => null);
    verified = !!order?.items?.some((i: any) => i.id === productId);
  }
  const review: Review = {
    id: "R" + Math.random().toString(36).slice(2, 10).toUpperCase(),
    productId, name: cleanText(input?.name, 80) || "Customer",
    stars: Math.min(5, Math.max(1, Number(input?.stars) | 0 || 5)),
    text, createdAt: new Date().toISOString(), helpful: 0, verified };
  const db = await table();
  if (db) {
    try {
      await db.prepare(`INSERT INTO product_reviews
        (id,product_id,name,stars,text,helpful,verified,created_at)
        VALUES (?,?,?,?,?,0,?,?)`)
        .bind(review.id, review.productId, review.name, review.stars,
          review.text, verified ? 1 : 0, review.createdAt).run();
      return review;
    } catch { /* file fallback */ }
  }
  fileSave([review, ...fileAll()]);
  return review;
}

export async function markHelpful(id: string): Promise<boolean> {
  const cleanId = cleanText(id, 40);
  if (!cleanId) return false;
  const db = await table();
  if (db) {
    try {
      const res = await db.prepare(
        "UPDATE product_reviews SET helpful=helpful+1 WHERE id=?")
        .bind(cleanId).run();
      if (res?.meta?.changes) return true;
    } catch { /* fallback */ }
  }
  const list = fileAll(); const r = list.find(x => x.id === cleanId);
  if (!r) return false;
  r.helpful += 1; fileSave(list);
  return true;
}
