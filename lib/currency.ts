// Currency ka ek hi usool (2026-12-30 price bug ke baad):
// Supplier se HAMESHA USD mango (countryCode mulk ka, currency USD) —
// qeemat ka base USD cents hai. Display conversion sirf asal FX rate se
// frontend par hoti hai.
// LEKIN supplier aksar USD ki jagah apni local currency (maslan PKR)
// bhejta hai aur row mein uski currency likhi hoti hai. Pehle guard
// sirf display currency ko pehchanta tha: US visitor ke liye PKR row
// "ajnabi" samajh kar product gira diya jata tha — feed/search mein
// 20 ki jagah 1-2 products reh jate thay (2026-12-30 live bug).
// Ab har row currency asal FX rate se USD mein badalti hai, chahe
// visitor kisi bhi mulk ka ho. Currency bilkul samajh na aaye tab hi
// qeemat 0 (product hide) — ghalat bari qeemat kabhi nahi.
export type LocaleCtx = {
  country: string;
  currency: "USD"; // supplier se mangi jane wali currency, hamesha USD
  displayCurrency: string; // customer ko dikhne wali mulk ki currency
  rate: number | null; // 1 USD = rate x displayCurrency
  rates?: Record<string, number> | null; // saari currencies ke asal rates
};

// Sell price ki ghair-mamooli hadd: $25,000 se bari qeemat currency
// ghalti samjhi jati hai. Asal mehngi cheez ($2,500+) is hadd se
// gayab nahi hoti — pehle $2,500 cap asal products bhi gira raha tha.
export const MAX_SELL_CENTS = 2_500_000; // $25,000
// Is se bari USD-label wali rakam bari-rate walay mulk (PKR/INR) mein
// asal mein local amount hoti hai jo ghalat label ke sath aayi.
const USD_LABEL_SUSPECT_CENTS = 250_000; // $2,500

const ALIASES: Record<string, string> = {
  "$": "USD", "US": "USD", "US$": "USD", "USD$": "USD",
  "RS": "PKR", "RS.": "PKR", "PKRS": "PKR",
  "₹": "INR", "RS.INR": "INR",
  "€": "EUR", "£": "GBP", "¥": "JPY", "د.إ": "AED",
};

export function toUsdCents(amountCents: number, rowCurrency: any,
  ctx?: LocaleCtx): number {
  if (!amountCents || amountCents < 0) return 0;
  let cur = String(rowCurrency || "USD").toUpperCase().trim();
  cur = ALIASES[cur] || cur;
  if (cur === "USD") {
    // USD label ke bawajood amount ghair-mamooli bara ho aur mulk ki
    // rate bari ho (PKR/INR jaisi) to ye asal mein local amount hai jo
    // ghalat label ke sath aaya — rate se divide karke theek karo.
    // Hide sirf tab jab divide ke baad bhi ghair-mamooli rahe.
    if (ctx?.rate && ctx.rate > 10 && amountCents > USD_LABEL_SUSPECT_CENTS) {
      const fixed = Math.round(amountCents / ctx.rate);
      if (fixed >= 25 && fixed <= MAX_SELL_CENTS) return fixed;
      return 0;
    }
    return amountCents <= MAX_SELL_CENTS ? amountCents : 0;
  }
  // Row ki asal currency: visitor ke mulk se alag ho tab bhi asal FX
  // rate se USD banao (supplier PKR bhejta hai, visitor US ka ho to bhi).
  const rate = ctx?.rates?.[cur]
    ?? (cur === ctx?.displayCurrency ? ctx?.rate : null);
  if (rate && rate > 0) {
    const usd = Math.round(amountCents / rate);
    // Sanity: amount asal mein chhota USD tha lekin label local lag
    // gaya (maslan $9.99 par PKR label) to converted qeemat ghair-
    // maqool chhoti hogi — aisi surat mein amount ko USD hi samjho.
    if (rate > 20 && usd < 10 && amountCents >= 25 && amountCents < 10000)
      return amountCents;
    return usd <= MAX_SELL_CENTS ? usd : 0;
  }
  // Currency samajh hi na aaye aur rate bhi na ho: andaza nahi,
  // qeemat 0 = product hide. (Rates aam tor par hamesha milte hain.)
  return 0;
}

// Display: USD cents -> mulk ki currency amount (frontend rate se).
export function displayAmount(usdCents: number, rate: number | null): number {
  return (usdCents / 100) * (rate && rate > 0 ? rate : 1);
}
