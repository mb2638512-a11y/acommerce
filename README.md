# Museshop
Boss ka apna online shop — Next.js + React + TypeScript + Tailwind + shadcn-style UI + Motion + Lucide.
Full-stack, all devices (phone/tablet/desktop). Web app first; Android later.
Live: https://museshop.omnitrade-agi.workers.dev (Cloudflare Workers)

## Supplier — sirf AliExpress
- Printful, Printify, CJ aur DummyJSON hata diye gaye hain. Sirf AliExpress hai.
- 111M+ catalog storage/RAM mein sync nahi hota: search/feed page par
  server-side live AliExpress API se sirf wahi page (max 50) aata hai.
- Sell price = AliExpress cost + 25% munafa (Admin se change ho sakta hai).
- Storage products: 0. Delivery charge customer se nahi; total sirf products.
- Real-time auto-sync: product pages 60s RAM cache, categories 15min,
  homepage/feed/search har 60s auto-refresh (tab wapas khulne par bhi),
  product/order price fresh AliExpress API se verify. AliExpress catalog
  webhook nahi deta, is liye short-interval live API polling hai.
- Flash sale / voucher / hero / trust cards nahi — saaf Daraz/AliExpress style.

## Keys (Boss paste karega, chat/GitHub kabhi nahi)
Cloudflare dashboard → Workers & Pages → museshop → Settings →
Variables and Secrets mein encrypted secrets:
`ADMIN_PASSWORD`, `ALIEXPRESS_APP_KEY`, `ALIEXPRESS_APP_SECRET`,
`ALIEXPRESS_ACCESS_TOKEN`, `ALIEXPRESS_TRACKING_ID`.
Keys lagte hi AliExpress catalog live ho jayega; exact total API khud batayega.

## Features
- Live search + suggestions, feed tabs, categories, one Filters button
- Product page, reviews, quantity, Buy Now, related products
- Cart + checkout: 1× Cash on Delivery + 1× Bank transfer (koi preselect nahi),
  coupon, empty cart total $0
- Order tracking, wishlist, newsletter
- Admin (owner only): AliExpress key/test, profit rate, coupons, orders, charts

## Production note
Cloudflare Workers par file storage persist nahi hoti — real orders/settings
ke liye D1/KV lagana baaki hai. Products/API catalog is se mutasir nahi.

## Run
npm install && npm run build
