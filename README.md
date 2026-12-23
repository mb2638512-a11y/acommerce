# Museshop
Boss ka apna online shop — Next.js + React + TypeScript + Tailwind + shadcn-style UI + Motion + Lucide.
Full-stack, all devices (phone/tablet/desktop). Web app first; Android later.

## Features
- Storefront: compact premium hero, one Filters button (category/price/sort), search, products APIs se LIVE (storage products 0; sirf RAM cache): DummyJSON catalog + Printful priced + Printify blueprints (inactive until Boss key/shop cost), real API categories, paginated Load-more
- Product page: reviews, quantity, Buy Now, related products
- Cart + checkout: ONE Cash on Delivery + ONE Bank transfer, coupon codes, free-shipping bar
- Order tracking, wishlist, newsletter
- Admin (owner only): analytics, orders, profit rate (default 25% over cost), coupons
- Dropshipping API backend: Printful, Printify, CJ Dropshipping, AliExpress (signed API). Products kabhi storage mein add nahi hote; har sync API se live, zero kharcha.
  Owner pastes keys in Admin -> Dropshipping API; keys stored server-side only (`data/supplier-keys.json`, gitignored).
  "Test all connected APIs" verifies each live connection; supplier search queries connected APIs.

## Run
npm install && npm run sync && ADMIN_PASSWORD=your-password npm run build && npm start
## Oracle deploy
See scripts/deploy-oracle.sh (separate `museshop` project dir + systemd service on the hub; apps never mixed).

Live catalog: runtime `lib/catalog.ts` APIs se products lata hai (RAM cache, disk storage nahi). `npm run sync` sirf live API counts check + purani product storage cleanup hai. Storage mein sirf orders/coupons/reviews/subscribers/settings/keys. Sell price = cost + 25% profit (Admin se change). CJ key ke baad, AliExpress DS approval ke baad live hoga.
