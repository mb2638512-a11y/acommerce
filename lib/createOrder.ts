import crypto from "crypto";
import { cleanText, type Order } from "./db";
import { saveOrder } from "./orders";
import { listCoupons } from "./settings";
import { getLiveProduct } from "./catalog";
import { freightQuote } from "./ds";
import { saveFreight } from "./freight-cache";
import { priceProduct } from "./pricing";
import { getSettings } from "./settings";

// Order creation shared: /api/orders (bank) aur /api/checkout/stripe (card)
// dono yahi use karte hain — price hamesha live catalog se verify,
// net-margin pricing model catalog pricer mein hai, delivery charge
// customer se nahi. Cost/freight/fee/munafa snapshot admin ke liye save
// hota hai, customer ko sirf qeemat jati hai (publicOrder).
// Checkout quote: har item ki asal delivery fee usi product+mulk+qty
// ke hisaab se dobara real-time check hoti hai (sab par ek jaisi fee
// kabhi nahi). Fee mile to qeemat usi hisaab se adjust, snapshot mein
// asal fee. Fee na mile to estimate rehta hai aur freightEstimated
// saaf true — andaza chhupaya nahi jata, admin note mein bhi aata hai.
export type QuoteItem = { id:string; name:string; qty:number;
  priceCents:number; cartPriceCents:number; costCents:number;
  freightCents:number; freightEstimated:boolean; freeDelivery:boolean;
  deliveryFeeCents:number; deliveryFeeEstimated:boolean;
  feeCents:number; profitCents:number; marginPercent:number;
  originalCostCents:number; source:string; externalId?:string;
  skuId?:string; skuAttr?:string };
export async function quoteItems(rawItems:any[],country:string):
  Promise<{items:QuoteItem[];unverified:number}>{
  const settings=await getSettings().catch(()=>undefined);
  const items:QuoteItem[]=[]; let unverified=0;
  for(const i of rawItems.slice(0,50)){
    const {product:p}=await getLiveProduct(String(i?.id||"").slice(0,120),country);
    if(!p) continue;
    const qty=Math.min(99,Math.max(1,Number(i?.qty)|0||1));
    const variant=i?.skuId&&p.variants
      ?p.variants.find(v=>v.skuId===String(i.skuId).slice(0,60)):undefined;
    const costCents=variant?.costCents||p.costCents;
    const originalCostCents=variant?.originalCostCents??p.originalCostCents??0;
    let freightCents=variant?.freightCents??p.freightCents??0;
    let freightEstimated=variant?.freightEstimated??p.freightEstimated??true;
    let deliveryFeeTotal:number|null=null; // is qty ki kul fee (supplier asal)
    // Real-time recheck is qty ke sath — cache qty=1 ka tha, order par
    // asal fee phir se supplier se confirm hoti hai.
    if(p.externalId){
      const q=await Promise.race([
        freightQuote(p.externalId,qty,country,variant?.skuId||p.skuId),
        new Promise<null>(r=>setTimeout(()=>r(null),6000))]).catch(()=>null);
      const priced=(q?.options||[]).filter(o=>o.freightCents!=null)
        .sort((a,b)=>(a.freightCents??0)-(b.freightCents??0));
      if(priced.length){
        const totalFreight=priced[0].freightCents!;
        deliveryFeeTotal=totalFreight;
        freightCents=Math.round(totalFreight/qty);
        freightEstimated=false;
        if(qty===1) await saveFreight({productId:p.externalId,country,
          freightCents:totalFreight,service:priced[0].service,
          minDays:priced[0].minDays,maxDays:priced[0].maxDays,
          source:"freight-query",checkedAt:Date.now()}).catch(()=>{});
      }
    }
    if(freightEstimated) unverified++;
    const b=priceProduct(costCents,originalCostCents,
      {category:p.category,freightCents:freightEstimated?null:freightCents,
       ...(settings?{settings}:{})});
    // Checkout qeemat bilkul wahi jo detail/cart mein dikhi (ek hi
    // pricing source) — asal freight qeemat nahi badalti, sirf snapshot.
    const livePriceCents=variant?.priceCents||p.priceCents||b.priceCents;
    // Jo rate cart mein dikha wahi checkout/order par (Boss): cart
    // qeemat live qeemat ke qareeb ho (max $0.50 ya 15% farq) to cart
    // wali hi chalti hai. Bara farq (supplier qeemat asal mein badli ya
    // client ne qeemat chheri) to live qeemat + saaf adjustment notice.
    const cartPrice=Math.max(0,Number(i?.priceCents)||0);
    const sellPriceCents=cartPrice>0&&
      Math.abs(cartPrice-livePriceCents)<=Math.max(50,Math.round(livePriceCents*0.15))
      ?cartPrice:livePriceCents;
    items.push({id:p.id,
      name:variant?.label&&variant.label!=="Standard"
        ?`${p.name} (${variant.label})`:p.name,qty,
      priceCents:sellPriceCents,
      cartPriceCents:cartPrice,
      costCents,freightCents:b.freightCents,
      freightEstimated:b.freightEstimated,
      freeDelivery:!b.freightEstimated&&b.freightCents===0,
      feeCents:b.feeCents,profitCents:sellPriceCents-costCents-b.feeCents,
      deliveryFeeCents:deliveryFeeTotal??b.freightCents*qty,
      deliveryFeeEstimated:b.freightEstimated,
      marginPercent:b.marginPercent,originalCostCents,
      source:p.source,externalId:p.externalId,
      skuId:variant?.skuId||p.skuId,skuAttr:variant?.skuAttr||p.skuAttr});
  }
  return {items,unverified};
}

export async function createOrder(b: any, payment: "card" | "bank" | "paypal" | "twocheckout"):
  Promise<{ order?: Order; error?: string; status?: number; adjustments?: any[]; unverified?: number }> {
  const name = cleanText(b?.name, 120), phone = cleanText(b?.phone, 40),
    address = cleanText(b?.address, 400), city = cleanText(b?.city, 120);
  const country = /^[A-Z]{2}$/.test(String(b?.country || "").toUpperCase())
    ? String(b.country).toUpperCase() : "PK";
  const rawItems = Array.isArray(b?.items) ? b.items.slice(0, 50) : [];
  const gift = !!b?.gift;
  const giftRecipient = gift ? cleanText(b?.giftRecipient, 120) || undefined : undefined;
  const giftMessage = gift ? cleanText(b?.giftMessage, 300) || undefined : undefined;
  const giftHidePrices = gift && !!b?.giftHidePrices;
  if (!rawItems.length) return { error: "Your cart is empty", status: 400 };
  if (name.length < 2) return { error: "Please enter your full name", status: 400 };
  if (!/^[+()\d][\d\s()+-]{6,19}$/.test(phone))
    return { error: "Please enter a valid phone number", status: 400 };
  if (address.length < 8)
    return { error: "Please enter your complete delivery address", status: 400 };
  if (city.length < 2) return { error: "Please enter your city", status: 400 };
  const { items, unverified } = await quoteItems(rawItems, country);
  if (!items.length) return { error: "No valid products", status: 400 };
  const subtotal = items.reduce((s, i) => s + i.priceCents * i.qty, 0);
  const deliveryFee = items.reduce((s, i) => s + i.deliveryFeeCents, 0);
  const coupon = (await listCoupons()).find(c => c.active &&
    c.code === cleanText(b?.coupon, 40).toUpperCase());
  const discount = coupon ? subtotal - Math.round(subtotal *
    (1 - Math.min(90, Math.max(0, coupon.percent)) / 100)) : 0;
  const total = subtotal - discount + deliveryFee;
  const order: Order = {
    id: "MS" + crypto.randomBytes(6).toString("hex").toUpperCase(),
    items, totalCents: total, payment, status: "pending",
    name, phone, address, city, country,
    coupon: coupon?.code, gift, giftRecipient, giftMessage, giftHidePrices, note: [cleanText(b?.note,300), gift ? `GIFT${giftRecipient ? ` for ${giftRecipient}` : ""}${giftMessage ? ` — card: ${giftMessage}` : ""}${giftHidePrices ? " — hide prices on parcel note" : ""}` : ""].filter(Boolean).join(" | ") || undefined, createdAt: new Date().toISOString(),
    freightCents: deliveryFee, subtotalCents: subtotal, discountCents: discount,
    deliveryFeeCents: deliveryFee, deliveryFeeEstimated: unverified > 0,
    adminNote: unverified
      ? `NEW ORDER — needs review. Delivery fee PAID BY CUSTOMER with order (supplier ko user ke paisay se). Fee not verified by supplier for ${unverified} item(s): estimate charged, verify actual freight before paying supplier.`
      : "NEW ORDER — needs review. Delivery fee PAID BY CUSTOMER with order (supplier ko user ke paisay se jayegi).",
  };
  await saveOrder(order);
  const adjustments = items.filter(i => i.cartPriceCents > 0 &&
    Math.abs(i.priceCents - i.cartPriceCents) >= 50)
    .map(i => ({ name: i.name, qty: i.qty,
      cartPriceCents: i.cartPriceCents, priceCents: i.priceCents,
      freeDelivery: i.freeDelivery }));
  return { order, adjustments, unverified };
}

// Public response: customer PII/cost kabhi wapas nahi.
export function publicOrder(order: Order) {
  return {
    id: order.id, totalCents: order.totalCents,
    subtotalCents: order.subtotalCents, discountCents: order.discountCents || 0,
    deliveryFeeCents: order.deliveryFeeCents ?? order.freightCents ?? 0,
    deliveryFeeEstimated: !!order.deliveryFeeEstimated,
    payment: order.payment,
    status: order.status, country: order.country || "PK",
    coupon: order.coupon, gift: !!order.gift, giftRecipient: order.giftRecipient, giftMessage: order.giftMessage, giftHidePrices: !!order.giftHidePrices, createdAt: order.createdAt,
    trackPath: `/track?order=${order.id}`,
    items: order.items.map(i => ({ name: i.name, qty: i.qty, priceCents: i.priceCents,
      deliveryFeeCents: (i as any).deliveryFeeCents ?? 0,
      deliveryFeeEstimated: !!(i as any).deliveryFeeEstimated,
      freeDelivery: !!(i as any).freeDelivery })),
  };
}
