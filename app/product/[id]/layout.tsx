import type { Metadata } from "next";
import { cache } from "react";
import { getLiveProduct } from "@/lib/catalog";

// Product SEO: asal naam/qeemat/rating se meta + schema. Supplier slow ho
// to 2.5s race ke baad aam meta — page kabhi SEO ki wajah se nahi rukta.
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://museshop.pages.dev";
const load = cache(async (id: string) => {
  try {
    const r = await Promise.race([
      getLiveProduct(id, "PK"),
      new Promise<null>(res => setTimeout(() => res(null), 2500)),
    ]);
    return r?.product || null;
  } catch { return null; }
});
export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const p: any = await load(id);
  if (!p) return { title: "Product" };
  const price = `$${(p.priceCents / 100).toFixed(2)}`;
  const desc = `${p.name} — ${price} on Museshop. ` +
    `${p.rating ? `Rated ${p.rating}. ` : ""}` +
    `${p.freeDelivery ? "Free delivery where shown. " : "Delivery fee shown at checkout. "}` +
    `Secure prepaid payment and order tracking.`;
  return {
    title: p.name.slice(0, 90),
    description: desc.slice(0, 300),
    alternates: { canonical: `${SITE}/product/${p.id}` },
    openGraph: { type: "website", title: p.name.slice(0, 90),
      description: desc.slice(0, 200), url: `${SITE}/product/${p.id}`,
      images: p.imageUrl ? [{ url: p.imageUrl }] : undefined },
    twitter: { card: "summary_large_image", title: p.name.slice(0, 90),
      description: desc.slice(0, 200),
      images: p.imageUrl ? [p.imageUrl] : undefined },
  };
}
export default async function ProductLayout(
  { children, params }: { children: React.ReactNode;
    params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p: any = await load(id);
  const schema = p ? {
    "@context": "https://schema.org", "@type": "Product",
    name: p.name, image: p.images?.length ? p.images : [p.imageUrl],
    description: String(p.description || p.name).slice(0, 500),
    sku: p.sku, category: p.category,
    ...(p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}),
    ...(p.rating ? { aggregateRating: { "@type": "AggregateRating",
      ratingValue: p.rating,
      reviewCount: Math.max(1, p.soldCount || 1) } } : {}),
    offers: { "@type": "Offer", url: `${SITE}/product/${p.id}`,
      priceCurrency: "USD", price: (p.priceCents / 100).toFixed(2),
      availability: p.stock > 0
        ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" },
  } : null;
  return <>
    {schema && <script type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}/>}
    {children}
  </>;
}
