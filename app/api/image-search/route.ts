import { NextResponse } from "next/server";
import { publicProduct } from "@/lib/db";
import { searchByImage, searchLiveCatalog, imageSearchKeyword } from "@/lib/catalog";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { countryFromRequest } from "@/lib/countries";

// Image search: photo server par save nahi hoti. Supplier API limit 100KB
// hai, frontend photo ko chhota karke bhejta hai; yahan bhi sakht limit.
const MAX_BYTES = 120 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(req: Request) {
  if (!rateLimit(`image-search:${clientIp(req)}`, 20, 60_000))
    return NextResponse.json({ error: "Too many image searches. Please wait a minute." }, { status: 429 });
  let form: FormData;
  try { form = await req.formData(); }
  catch { return NextResponse.json({ error: "Please choose a product photo." }, { status: 400 }); }
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0)
    return NextResponse.json({ error: "Please choose a product photo." }, { status: 400 });
  if (!TYPES.has(file.type))
    return NextResponse.json({ error: "Only JPG, PNG or WebP photos work for image search." }, { status: 400 });
  if (file.size > MAX_BYTES)
    return NextResponse.json({ error: "Photo is too large. Please try a smaller photo." }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Asal image hai ya nahi — magic bytes check, sirf naam/type par bharosa nahi.
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isWebp = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45;
  if (!isJpeg && !isPng && !isWebp)
    return NextResponse.json({ error: "That file is not a valid photo." }, { status: 400 });
  const country = countryFromRequest(req);
  const { products, error } = await searchByImage(bytes, "photo.jpg", file.type, country);
  if (error && !products.length)
    return NextResponse.json({ error, products: [] }, { status: 502 });
  // Photo matches chand hi aate hain — titles se keyword nikaal kar
  // text search auto chalao, "More like this" infinite scroll ke liye
  // pehla page yahin de do, baaki frontend /api/products se lata hai.
  const keyword = imageSearchKeyword(products);
  let similar: typeof products = [], nextOffset = 0, hasMore = false;
  if (keyword) {
    const exactIds = new Set(products.map(p => p.id));
    try {
      const page = await searchLiveCatalog({ q: keyword, limit: 20, offset: 0, country });
      similar = page.products.filter(p => !exactIds.has(p.id));
      nextOffset = page.nextOffset; hasMore = page.hasMore;
      // Keyword tang nikla aur milte julte kam hain: chhota keyword
      // (pehle 2 words) se aur jodo, duplicate hata kar.
      const short = keyword.split(" ").slice(0, 2).join(" ");
      if (similar.length < 10 && short && short !== keyword) {
        const wide = await searchLiveCatalog({ q: short, limit: 20, offset: 0, country })
          .catch(() => null);
        if (wide) {
          const seen = new Set([...exactIds, ...similar.map(p => p.id)]);
          similar = [...similar, ...wide.products.filter(p => !seen.has(p.id))];
          if (!hasMore) { hasMore = wide.hasMore; }
        }
      }
    } catch { /* similar fail ho to exact matches phir bhi dikhen */ }
  }
  return NextResponse.json({
    products: products.map(publicProduct),
    similar: similar.map(publicProduct),
    keyword, nextOffset, hasMore,
  }, { headers: { "Cache-Control": "no-store" } });
}
