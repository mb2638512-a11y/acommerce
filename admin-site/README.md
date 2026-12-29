# Museshop Admin (alag site)

Static admin dashboard, koi build step nahi. Store backend API
(`https://museshop.omnitrade-agi.workers.dev/api/admin`) se baat karta hai,
password `x-admin-password` header mein jata hai aur sirf browser session
(memory) mein rehta hai.

## Deploy (Cloudflare Workers static assets)

```bash
cd admin-site
npx wrangler deploy
```

Is se site `https://museshop-admin.omnitrade-agi.workers.dev` par live hogi.
Backend CORS sirf isi origin + localhost ko allow karta hai
(`app/api/admin/route.ts` mein `ADMIN_ORIGINS`).

## Local test

```bash
cd admin-site
python3 -m http.server 8080
# http://localhost:8080 kholo, admin password dalo
```

## Zaroori

- Store worker par `ADMIN_PASSWORD` secret set hona chahiye (8+ characters),
  warna login nahi hoga.
- API base URL badalna ho to `app.js` ke top par `API_BASE` ek hi jagah hai.
