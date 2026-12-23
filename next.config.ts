import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  output: "standalone",
  // Sirf known supplier/catalog CDNs — open image proxy (**) band.
  images: { remotePatterns: [
    { protocol: "https", hostname: "cdn.dummyjson.com" },
    { protocol: "https", hostname: "files.cdn.printful.com" },
    { protocol: "https", hostname: "images.printify.com" },
    { protocol: "https", hostname: "*.alicdn.com" },
    { protocol: "https", hostname: "*.cjdropshipping.com" },
  ]},
  async headers(){ return [{ source: "/:path*", headers: [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ]}]; },
};
export default nextConfig;
