import { NextResponse } from "next/server";
import { topSearches } from "@/lib/search-log";
import { rateLimit, clientIp } from "@/lib/ratelimit";

// Top searches: asal search log ki ginti se, kami asal categories se
// (un ke sath count null — jhoota number kabhi nahi).
export async function GET(req: Request) {
  if (!rateLimit(`top-searches:${clientIp(req)}`, 120, 60_000))
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const limit = Math.min(20, Math.max(1, Number(new URL(req.url).searchParams.get("limit") || 10) || 10));
  const top = await topSearches(limit).catch(() => []);
  return NextResponse.json({ top }, {
    headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" },
  });
}
