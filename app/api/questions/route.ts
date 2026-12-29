import { NextResponse } from "next/server";
import { askQuestion, listQuestions } from "@/lib/questions";
import { cleanText } from "@/lib/db";
import { rateLimit, clientIp } from "@/lib/ratelimit";

// Public Q&A: jawab wale sawal hi dikhte hain. Sawal poochna rate-limited.
export async function GET(req: Request) {
  const productId = cleanText(new URL(req.url).searchParams.get("productId"), 60);
  if (!productId) return NextResponse.json({ questions: [] });
  const questions = await listQuestions(productId, true).catch(() => []);
  return NextResponse.json({
    questions: questions.map((q:any) => ({ id: q.id, name: q.name, question: q.question,
      answer: q.answer, createdAt: q.createdAt })),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  if (!rateLimit(`questions:${clientIp(req)}`, 5, 10 * 60_000))
    return NextResponse.json({ error: "Too many questions. Please wait a few minutes." }, { status: 429 });
  let b: any;
  try { b = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  const question = cleanText(b?.question, 500);
  if (question.length < 3)
    return NextResponse.json({ error: "Please write your question." }, { status: 400 });
  if (/https?:\/\/|www\./i.test(question))
    return NextResponse.json({ error: "Links are not allowed in questions." }, { status: 400 });
  const q = await askQuestion(cleanText(b?.productId, 60),
    cleanText(b?.name, 60), question);
  if (!q) return NextResponse.json({ error: "Could not save your question." }, { status: 400 });
  return NextResponse.json({ ok: true,
    message: "Question sent. The answer will appear here once we reply." });
}
