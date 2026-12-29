import crypto from "crypto";
// OAuth callback: AliExpress code -> access/refresh token exchange.
// Token sirf is page par account holder ko dikhta hai taake woh Cloudflare
// secrets mein save kare; kahin store/log nahi hota.
export const dynamic = "force-dynamic";
const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code") || "";
  const appKey = process.env.ALIEXPRESS_APP_KEY || "";
  const secret = process.env.ALIEXPRESS_APP_SECRET || "";
  const page = (body: string) => new Response(
    `<!doctype html><meta name="robots" content="noindex"><title>Museshop authorization</title><body style="font-family:sans-serif;max-width:640px;margin:40px auto;padding:0 16px">${body}</body>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  if (!code) return page("<h1>No authorization code</h1><p>Start authorization again from the store admin.</p>");
  if (!appKey || !secret) return page("<h1>Store keys missing</h1><p>App key/secret are not saved in the store backend yet.</p>");
  const params: Record<string, string> = {
    app_key: appKey, timestamp: String(Date.now()), sign_method: "sha256", code,
  };
  const base = "/auth/token/create" + Object.keys(params).sort().map(k => k + params[k]).join("");
  params.sign = crypto.createHmac("sha256", secret).update(base).digest("hex").toUpperCase();
  try {
    const r = await fetch("https://api-sg.aliexpress.com/rest/auth/token/create", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params), signal: AbortSignal.timeout(20000),
    });
    const d: any = await r.json().catch(() => null);
    const access = d?.access_token || d?.result?.access_token || "";
    const refresh = d?.refresh_token || d?.result?.refresh_token || "";
    if (!access) return page(`<h1>Authorization failed</h1><p>${esc(String(d?.message || d?.msg || d?.code || "Unknown error"))}</p>`);
    return page(`<h1>Authorized</h1>
      <p>Save these two values in the store backend secrets, then close this page. Do not share them.</p>
      <label>ALIEXPRESS_ACCESS_TOKEN<br><input readonly style="width:100%" value="${esc(access)}" onclick="this.select()"></label>
      <br><br><label>ALIEXPRESS_REFRESH_TOKEN<br><input readonly style="width:100%" value="${esc(refresh)}" onclick="this.select()"></label>`);
  } catch {
    return page("<h1>Authorization failed</h1><p>Could not reach the authorization server. Try again.</p>");
  }
}
