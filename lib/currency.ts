// Currency ka ek hi usool (2026-12-30 price bug ke baad):
// Supplier se HAMESHA USD mango (countryCode mulk ka, currency USD) —
// qeemat ka base USD cents hai. Display conversion sirf asal FX rate se
// frontend par hoti hai. Supplier phir bhi local currency bhej de aur
// row apni currency saaf bataye, to rate se divide karke USD base banta
// hai. Currency samajh na aaye to qeemat 0 (product hide) — ghalat bari
// qeemat (maslan PKR amount USD samajh kar dobara 276x) kabhi nahi.
export type LocaleCtx = {
  country: string;
  currency: "USD"; // supplier se mangi jane wali currency, hamesha USD
  displayCurrency: string; // customer ko dikhne wali mulk ki currency
  rate: number | null; // 1 USD = rate x displayCurrency
};

// Sell price ki sakht hadd: is se bari qeemat currency ghalti samjhi
// jati hai, product list/detail mein nahi dikhta.
export const MAX_SELL_CENTS = 250_000; // $2,500

export function toUsdCents(amountCents: number, rowCurrency: any,
  ctx?: LocaleCtx): number {
  if (!amountCents || amountCents < 0) return 0;
  const cur = String(rowCurrency || "USD").toUpperCase().trim();
  if (cur === "USD" || cur === "$" || cur === "US") {
    // USD label ke bawajood amount ghair-mamooli bara ho aur mulk ki
    // rate bari ho (PKR/INR jaisi) to ye asal mein local amount hai jo
    // ghalat label ke sath aaya — rate se divide karke theek karo.
    if (ctx?.rate && ctx.rate > 10 && amountCents > MAX_SELL_CENTS) {
      const fixed = Math.round(amountCents / ctx.rate);
      if (fixed >= 25 && fixed <= MAX_SELL_CENTS) return fixed;
    }
    return amountCents;
  }
  if (ctx?.rate && cur === ctx.displayCurrency)
    return Math.round(amountCents / ctx.rate);
  // Ajnabi currency, rate nahi: andaza nahi, qeemat 0 = product hide.
  return 0;
}

// Display: USD cents -> mulk ki currency amount (frontend rate se).
export function displayAmount(usdCents: number, rate: number | null): number {
  return (usdCents / 100) * (rate && rate > 0 ? rate : 1);
}
