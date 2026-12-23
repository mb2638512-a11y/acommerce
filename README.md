# Museshop
Boss ka apna online shop — Next.js + React + TypeScript + Tailwind + shadcn-style UI + Motion + Lucide.
Full-stack, all devices (phone/tablet/desktop). Web app first; Android later.

## Features
- Storefront: compact premium hero, one Filters button (category/price/sort), search, 3,943 products in store (806 priced & sellable: 194 catalog + 612 Printful with real variant costs; 3,137 Printify blueprints imported inactive until Boss key/shop sync gives real cost), 5,024 categories, paginated Load-more
- Product page: reviews, quantity, Buy Now, related products
- Cart + checkout: ONE Cash on Delivery + ONE Bank transfer, coupon codes, free-shipping bar
- Order tracking, wishlist, newsletter
- Admin (owner only): analytics, orders, profit rate (default 40% over cost), coupons
- Dropshipping API backend: Printful, Printify, CJ Dropshipping, AliExpress (signed API).
  Owner pastes keys in Admin -> Dropshipping API; keys stored server-side only (`data/supplier-keys.json`, gitignored).
  "Test all connected APIs" verifies each live connection; supplier search queries connected APIs.

## Run
npm install && npm run sync && ADMIN_PASSWORD=your-password npm run build && npm start
## Oracle deploy
See scripts/deploy-oracle.sh (separate `museshop` project dir + systemd service on the hub; apps never mixed).

Full catalog sync: `npm run sync` (scripts/sync-catalog.mjs) — DummyJSON + Printful all-products with variant prices + Printify all blueprints; preserves orders/coupons. CJ/AliExpress sync after Boss pastes keys in Admin.
