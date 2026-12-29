import { getD1 } from "./orders";
import { readDB, writeDB, cleanText } from "./db";

// Product Q&A: customer sawal, admin jawab. D1 table product_questions,
// local/file fallback db.json mein. Jawab ke baghair sawal public nahi
// dikhta (spam/moderation) — admin jawab de tabhi page par aata hai.
export type Question = { id: string; productId: string; name: string;
  question: string; answer?: string; createdAt: string; answeredAt?: string };

let tableReady: Promise<any> | null = null;
async function table() {
  if (!tableReady) tableReady = tableInner().then(db => { if (!db) tableReady = null; return db; });
  return tableReady;
}
async function tableInner() {
  const db = await getD1();
  if (!db) return null;
  try {
    await db.prepare(`CREATE TABLE IF NOT EXISTS product_questions (
      id TEXT PRIMARY KEY, product_id TEXT NOT NULL, name TEXT NOT NULL,
      question TEXT NOT NULL, answer TEXT, created_at TEXT NOT NULL,
      answered_at TEXT)`).run();
    return db;
  } catch { return null; }
}
const rowQ = (r: any): Question => ({ id: r.id, productId: r.product_id,
  name: r.name, question: r.question, answer: r.answer || undefined,
  createdAt: r.created_at, answeredAt: r.answered_at || undefined });

function fileAll(): Question[] {
  const db: any = readDB();
  return Array.isArray(db.questions) ? db.questions : [];
}
function fileSave(list: Question[]) {
  const db: any = readDB(); db.questions = list.slice(0, 2000); writeDB(db);
}

export async function askQuestion(productId: string, name: string, question: string) {
  const q: Question = {
    id: "Q" + Math.random().toString(36).slice(2, 10).toUpperCase(),
    productId: cleanText(productId, 60), name: cleanText(name, 60) || "Customer",
    question: cleanText(question, 500), createdAt: new Date().toISOString(),
  };
  if (!q.productId || q.question.length < 3) return null;
  const db = await table();
  if (db) {
    try {
      await db.prepare(`INSERT INTO product_questions
        (id,product_id,name,question,answer,created_at,answered_at)
        VALUES (?,?,?,?,NULL,?,NULL)`)
        .bind(q.id, q.productId, q.name, q.question, q.createdAt).run();
      return q;
    } catch { /* file fallback */ }
  }
  fileSave([q, ...fileAll()]);
  return q;
}

export async function listQuestions(productId?: string, answeredOnly = false) {
  const db = await table();
  if (db) {
    try {
      const sql = productId
        ? `SELECT * FROM product_questions WHERE product_id=? ${answeredOnly ? "AND answer IS NOT NULL" : ""} ORDER BY created_at DESC LIMIT 100`
        : `SELECT * FROM product_questions ORDER BY created_at DESC LIMIT 200`;
      const stmt = db.prepare(sql);
      const { results } = productId ? await stmt.bind(productId).all() : await stmt.all();
      if (results?.length) return results.map(rowQ);
      if (productId) return [];
    } catch { /* fallback */ }
  }
  return fileAll().filter(q => (!productId || q.productId === productId) &&
    (!answeredOnly || q.answer));
}

export async function answerQuestion(id: string, answer: string) {
  const text = cleanText(answer, 1000);
  if (!text) return false;
  const db = await table();
  if (db) {
    try {
      const res = await db.prepare(
        "UPDATE product_questions SET answer=?, answered_at=? WHERE id=?")
        .bind(text, new Date().toISOString(), id).run();
      if (res?.meta?.changes) return true;
    } catch { /* fallback */ }
  }
  const list = fileAll(); const q = list.find(x => x.id === id);
  if (!q) return false;
  q.answer = text; q.answeredAt = new Date().toISOString(); fileSave(list);
  return true;
}
