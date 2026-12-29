// @opennextjs/cloudflare local dev mein installed nahi hota; Cloudflare build
// mein real package aata hai. Sirf getCloudflareContext ki shape chahiye.
declare module "@opennextjs/cloudflare" {
  export function getCloudflareContext(): {
    env: Record<string, any>;
    ctx?: { waitUntil(promise: Promise<unknown>): void };
  };
  export function defineCloudflareConfig(config?: Record<string, any>): Record<string, any>;
}
