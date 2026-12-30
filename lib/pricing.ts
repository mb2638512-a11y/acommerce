// Museshop pricing model (Boss 2026-12-30): acha munafa + sab se kam qeemat.
// Purana flat 25% markup khatam. Ab:
//   price = supplier cost / (1 - net margin - payment fee)
// Delivery fee qeemat mein NAHI (Boss 2026-12-30): user order ke sath
// alag deta hai, supplier ko user ke paisay se jati hai. Munafa sirf
// product rate se. Freight fields sirf delivery-fee hisaab ke liye.
// Margin tiers: sasta (<$5) 25%, darmiyana ($5-20) 20%, mehnga ($20+) 15%
// — mehngi cheez par margin kam taake qeemat market se upar na jaye.
// Cap: qeemat supplier ki asal original qeemat se upar kabhi nahi
// (warna discount jhoota lagega). Psychological rounding .49/.99.
// Ye saari rakamain internal/admin hain — customer ko sirf priceCents
// aur asal compareAt (supplier original) dikhta hai, cost/freight/fee/
// munafa kabhi public nahi (publicProduct strip karta hai).
export type PricingSettings = {
  marginLowPercent: number;   // cost < $5
  marginMidPercent: number;   // $5 <= cost < $20
  marginHighPercent: number;  // cost >= $20
  paymentFeePercent: number;  // gateway fee buffer, default 4
  freightBufferPercent: number; // asal freight na mile to cost ka itna %
  freightMinCents: number;    // freight estimate ki kam az kam hadd
  freightMaxCents: number;    // freight estimate ki zyada se zyada hadd (0 = no cap)
};
export const DEFAULT_PRICING: PricingSettings = {
  marginLowPercent: 25, marginMidPercent: 20, marginHighPercent: 15,
  paymentFeePercent: 4, freightBufferPercent: 12,
  freightMinCents: 49, freightMaxCents: 999,
};
export type PriceBreakdown = {
  costCents: number; originalCostCents: number;
  freightCents: number; freightEstimated: boolean;
  feeCents: number; profitCents: number;
  marginPercent: number; // target tier
  priceCents: number; compareAtCents: number; capped: boolean;
};

// Bhaari/bari categories ka freight zyada hota hai — estimate wahan
// mehfooz (zyada) rakho, halki categories mein kam.
const HEAVY = /furniture|automobile|automotive|motorcycle|bicycle|cycling|fitness|exercise|sports equipment|garden|tools|home improvement|appliance/i;
const LIGHT = /jewelry|jewellery|watch|beauty|makeup|phone case|sticker|hair|nail/i;
export function estimateFreightCents(costCents: number, category = "",
  s: PricingSettings = DEFAULT_PRICING): number {
  if (costCents <= 0) return 0;
  const mult = HEAVY.test(category) ? 1.8 : LIGHT.test(category) ? 0.6 : 1;
  let est = Math.round(costCents * (s.freightBufferPercent / 100) * mult);
  est = Math.max(Math.round(s.freightMinCents * mult), est);
  if (s.freightMaxCents > 0) est = Math.min(s.freightMaxCents, est);
  return est;
}
export function marginTierPercent(costCents: number,
  s: PricingSettings = DEFAULT_PRICING): number {
  if (costCents < 500) return s.marginLowPercent;
  if (costCents < 2000) return s.marginMidPercent;
  return s.marginHighPercent;
}
// Psychological rounding: agla .49/.99. Chhoti qeemat par ye qadam bara
// padta hai, wahan .09/.29/.49/.69/.99 steps use hote hain.
export function psychRoundUp(cents: number): number {
  if (cents <= 0) return 0;
  const steps = cents < 500 ? [9, 29, 49, 69, 99] : [49, 99];
  const dollars = Math.floor(cents / 100), rem = cents % 100;
  for (const st of steps) if (rem <= st) return dollars * 100 + st;
  return (dollars + 1) * 100 + steps[0];
}
export function psychRoundDown(cents: number): number {
  if (cents <= 0) return 0;
  const steps = cents < 500 ? [99, 69, 49, 29, 9] : [99, 49];
  const dollars = Math.floor(cents / 100), rem = cents % 100;
  for (const st of steps) if (rem >= st) return dollars * 100 + st;
  return dollars > 0 ? (dollars - 1) * 100 + 99 : cents;
}

export function priceProduct(costCents: number, originalCostCents = 0,
  opts: { category?: string; freightCents?: number | null;
    settings?: PricingSettings } = {}): PriceBreakdown {
  const s = opts.settings || DEFAULT_PRICING;
  const cost = Math.max(0, Math.round(costCents || 0));
  const original = Math.max(0, Math.round(originalCostCents || 0));
  const margin = marginTierPercent(cost, s);
  if (cost <= 0) return { costCents: 0, originalCostCents: original,
    freightCents: 0, freightEstimated: false, feeCents: 0, profitCents: 0,
    marginPercent: margin, priceCents: 0, compareAtCents: 0, capped: false };
  // EK HI PRICING SOURCE (Boss 2026-12-30): sell price hamesha cost +
  // freight ESTIMATE se banti hai — feed, detail, cart, checkout sab par
  // ek jaisi. Asal supplier freight (detail/checkout par milti hai) qeemat
  // KABHI nahi badalti; wo sirf profit/admin hisaab mein jati hai.
  // Pehle detail par asal freight jud kar qeemat feed se 5-6 guna ho jati
  // thi (softball feed Rs 689, detail Rs 4,009).
  const hasActual = opts.freightCents != null && Number.isFinite(opts.freightCents);
  // Category par freight estimate NAHI badalta (rate audit 2026-12-30):
  // feed par top category (heavy) aur detail par sub category (light)
  // aati thi, estimate farq se ek hi product ki qeemat har surface par
  // alag ho jati thi. Estimate sirf cost se — har jagah ek rate.
  const freight = hasActual ? Math.max(0, Math.round(opts.freightCents!))
    : estimateFreightCents(cost, "", s);
  const denom = Math.max(0.1, 1 - margin / 100 - s.paymentFeePercent / 100);
  let price = psychRoundUp(Math.ceil(cost / denom));
  // Cap: supplier original se upar kabhi nahi. Cap lage to neeche wala
  // .49/.99 taake asal discount bhi dikhe aur qeemat hadd ke andar rahe.
  let capped = false;
  if (original > cost && price > original) {
    capped = true;
    const down = psychRoundDown(original);
    price = down > cost ? down : original;
  }
  const fee = Math.round(price * (s.paymentFeePercent / 100));
  return { costCents: cost, originalCostCents: original,
    freightCents: freight, freightEstimated: !hasActual,
    feeCents: fee, profitCents: price - cost - fee,
    marginPercent: margin, priceCents: price,
    // Compare-at sirf asal supplier original, aur sirf jab qeemat us se
    // kam ho — fake discount kabhi nahi.
    compareAtCents: original > price ? original : price, capped };
}
