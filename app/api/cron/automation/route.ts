import { NextResponse } from "next/server";
import crypto from "crypto";
import { runAutomation } from "@/lib/automation";
import { warmPopularFeeds } from "@/lib/feeds";
import { rateLimit, clientIp } from "@/lib/ratelimit";

// Automation cron endpoint. CRON_SECRET env secret set na ho to locked (503).
// Caller header: x-cron-secret: <secret>  (ya Authorization: Bearer <secret>)
// Cloudflare Cron Trigger OpenNext worker ke sath seedha scheduled handler
// nahi deta, is liye ye endpoint kisi bhi scheduler se hit karo — README
// mein tareeqa likha hai. Secret kabhi response/log mein nahi jata.
function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET || "";
  if (secret.length < 16) return false;
  const given = req.headers.get("x-cron-secret") ||
    (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!given) return false;
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(secret).digest();
  return crypto.timingSafeEqual(a, b);
}

async function handle(req: Request) {
  if (!rateLimit(`cron:${clientIp(req)}`, 30, 60_000))
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  if (!process.env.CRON_SECRET || process.env.CRON_SECRET.length < 16)
    return NextResponse.json(
      { error: "Automation is not configured yet" }, { status: 503 });
  if (!authorized(req))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    // Orders automation + popular feeds D1 cache warm (list auto-sync):
    // home, feed tabs, aam searches, top categories pehle se taaza.
    const [report, feeds] = await Promise.all([
      runAutomation(),
      warmPopularFeeds().catch(() => ({ warmed: 0, failed: -1 })),
    ]);
    return NextResponse.json({ ok: true, report: { ...report, feeds } },
      { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Internal detail kabhi bahir nahi.
    return NextResponse.json({ error: "Automation failed" }, { status: 500 });
  }
}

export async function POST(req: Request) { return handle(req); }
export async function GET(req: Request) { return handle(req); }
