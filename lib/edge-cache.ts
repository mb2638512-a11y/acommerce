// Cloudflare edge cache (caches.default) sirf public GET list/home ke liye.
// Pehli call supplier se, baad wali edge se foran; purana jawab stale window
// mein foran milta hai aur fresh peeche waitUntil se refresh hota hai.
// Admin/checkout/order/detail kabhi yahan se nahi guzarte. Local dev par
// caches.default nahi hota — safe fallback seedha producer chalata hai.
// Qeemat cache mein purani ho sakti hai; order par server live verify karta hai.

type Produced = { body: unknown; status?: number; cacheable?: boolean };

const CLIENT_HEADERS = {
  "Cache-Control": "public, max-age=30, s-maxage=120, stale-while-revalidate=600",
  "Content-Type": "application/json",
};

function edgeCache(): any | null {
  try {
    const c = (globalThis as any).caches;
    return c?.default ?? null;
  } catch {
    return null;
  }
}

async function waitUntil(p: Promise<unknown>) {
  try {
    const mod = await import("@opennextjs/cloudflare").catch(() => null);
    const ctx = (mod as any)?.getCloudflareContext?.()?.ctx;
    if (ctx?.waitUntil) {
      ctx.waitUntil(p.catch(() => {}));
      return;
    }
  } catch {}
  // Local/fallback: peeche chalao, jawab mat roko.
  p.catch(() => {});
}

// Ek hi matlab wale URL ek hi cache key: params sort + khaali/default hatao.
export function cacheKeyUrl(req: Request): string {
  const u = new URL(req.url);
  const params = [...u.searchParams.entries()]
    .filter(([, v]) => v !== "" && v !== "0")
    .sort(([a], [b]) => a.localeCompare(b));
  const qs = new URLSearchParams(params).toString();
  return `${u.origin}${u.pathname}${qs ? `?${qs}` : ""}`;
}

export async function edgeCachedJson(
  req: Request,
  opts: { freshMs?: number; staleMs?: number },
  produce: () => Promise<Produced>,
): Promise<Response> {
  const freshMs = opts.freshMs ?? 60_000;
  const staleMs = opts.staleMs ?? 600_000;
  const cache = edgeCache();
  const key = cache ? new Request(cacheKeyUrl(req), { method: "GET" }) : null;

  const store = async (produced: Produced) => {
    if (!cache || !key || produced.cacheable === false || (produced.status ?? 200) !== 200) return;
    const stored = new Response(JSON.stringify(produced.body), {
      headers: {
        "Content-Type": "application/json",
        // Edge par fresh+stale tak rakho; SWR ka faisla x-ms-cached-at se hota hai.
        "Cache-Control": `public, s-maxage=${Math.ceil((freshMs + staleMs) / 1000)}`,
        "x-ms-cached-at": String(Date.now()),
      },
    });
    await cache.put(key, stored).catch(() => {});
  };

  const respond = async (res: Response, state: string) => {
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: { ...CLIENT_HEADERS, "x-ms-cache": state },
    });
  };

  if (cache && key) {
    const hit = await cache.match(key).catch(() => null);
    if (hit) {
      const at = Number(hit.headers.get("x-ms-cached-at") || 0);
      const age = Date.now() - at;
      if (at && age < freshMs) return respond(hit, "HIT");
      if (at && age < freshMs + staleMs) {
        // Purana foran, fresh peeche — user supplier ka intezar nahi karta.
        await waitUntil(produce().then(store));
        return respond(hit, "STALE");
      }
    }
  }

  const produced = await produce();
  if (cache && key) await waitUntil(store(produced));
  return new Response(JSON.stringify(produced.body), {
    status: produced.status ?? 200,
    headers: { ...CLIENT_HEADERS, "x-ms-cache": cache ? "MISS" : "BYPASS" },
  });
}
