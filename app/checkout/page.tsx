"use client"; import { useEffect, useState } from "react"; import Link from "next/link"; import { CreditCard, Landmark, Trash2, Wallet, TicketPercent, X, ShieldCheck, PackageSearch, RotateCcw, Gift } from "lucide-react";
import { Button } from "@/components/ui/button"; import { useStore } from "@/components/store"; import { thumb } from "@/lib/utils"; import { COUNTRIES } from "@/lib/countries";
export default function Checkout(){ const {cart,setCart,total,setQty,remove,country="PK",countryName="Pakistan",currency="PKR",fxStale=false,fmt=(c:number)=>"$"+(c/100).toFixed(2),fmtUsd=(c:number)=>"$"+(c/100).toFixed(2),t=(k:string)=>k}=useStore(); const [f,setF]=useState({name:"",phone:"",address:"",city:"",country:"PK",coupon:"",note:"",gift:false,giftRecipient:"",giftMessage:"",giftHidePrices:false}); const [savedAddr,setSavedAddr]=useState<any[]>([]); const [saveAddr,setSaveAddr]=useState(true); const [pay,setPay]=useState(""); const [done,setDone]=useState<any>(null); const [err,setErr]=useState(""); const [disc,setDisc]=useState(0); const [methods,setMethods]=useState<any>(null); const [ship,setShip]=useState<any>(null); const [shipLoading,setShipLoading]=useState(false); const [busy,setBusy]=useState(false); const [quote,setQuote]=useState<any>(null); const [quoteLoading,setQuoteLoading]=useState(false); const [fieldErr,setFieldErr]=useState<Record<string,string>>({}); const [coupons,setCoupons]=useState<any[]>([]);
 useEffect(()=>{ try{ setSavedAddr(JSON.parse(localStorage.getItem("ms-addresses")||"[]")); }catch{} },[]);
 // Coupon finder: asal active coupons, behtreen khud suggest.
 useEffect(()=>{ fetch("/api/coupons").then(r=>r.json())
   .then(d=>{ if(Array.isArray(d.coupons)) setCoupons(
     [...d.coupons].sort((a:any,b:any)=>b.percent-a.percent)); }).catch(()=>{}); },[]);
 useEffect(()=>{ setF(prev=>prev.country===country?prev:{...prev,country}); },[country]);
 useEffect(()=>{ try{ const code=localStorage.getItem("ms-coupon")||"";
  if(code){ setF(prev=>({...prev,coupon:code}));
   fetch("/api/coupons",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code})})
    .then(r=>r.json()).then(d=>{ if(d.percent)setDisc(d.percent); }).catch(()=>{}); } }catch{} },[]);
 useEffect(()=>{fetch("/api/checkout/methods").then(r=>r.json()).then(d=>{ if(!d.methods)return; setMethods(d.methods);
  setPay(prev=>prev||(d.methods.paypal?"paypal":d.methods.twocheckout?"twocheckout":d.methods.stripe?"card":d.methods.bank?"bank":"")); }).catch(()=>setMethods({bank:true}));},[]);
 const cartKey=cart.map((i:any)=>`${String(i.id).replace(/[^0-9]/g,"")}:${i.qty}`).join(",");
 useEffect(()=>{ if(done||!cartKey){ if(!done)setShip(null); return; }
  setShip(null); setShipLoading(true); let live=true;
  fetch(`/api/delivery?items=${encodeURIComponent(cartKey)}&country=${f.country}`).then(r=>r.json())
   .then(d=>{if(live){setShip(d.estimate||null);setShipLoading(false);}})
   .catch(()=>{if(live){setShip(null);setShipLoading(false);}});
  return ()=>{live=false;}; },[cartKey,f.country,done]);
 useEffect(()=>{ if(done||!cart.length){setQuote(null);return;}
  setQuoteLoading(true); let live=true;
  const t=setTimeout(()=>{ fetch("/api/checkout/quote",{method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({country:f.country,items:cart})})
   .then(r=>r.json()).then(d=>{if(live){setQuote(d.error?null:d);setQuoteLoading(false);
     // Quote ki qeemat hi cart lines par bhi — summary aur lines mein
     // alag rate kabhi nahi (rate audit).
     if(d.items?.length) setCart((cur:any[])=>{ let changed=false;
       const next=cur.map((ci:any)=>{ const q=d.items.find((x:any)=>
         x.id===ci.id&&(!ci.skuId||!x.skuId||x.skuId===ci.skuId));
         if(q&&q.priceCents>0&&q.priceCents!==ci.priceCents){
           changed=true; return {...ci,priceCents:q.priceCents}; }
         return ci; });
       return changed?next:cur; }); }})
   .catch(()=>{if(live){setQuote(null);setQuoteLoading(false);}}); },400);
  return ()=>{live=false;clearTimeout(t);}; },[cartKey,f.country,done]);
 const shipText=shipLoading?"Checking delivery time…":ship?`Estimated delivery: ${ship.minDays??ship.maxDays}–${ship.maxDays??ship.minDays} days`:"Delivery time confirmed after order";
 if(done) return <div className="mt-10 bg-white rounded-3xl border p-8 text-center"><h1 className="text-2xl font-black">Order placed 🎉</h1><p className="mt-2 text-zinc-600">Order ID <b>{done.id}</b> · Total <b>{fmt(done.totalCents)}</b> · {done.payment==="card"?"Card payment received":"Bank transfer — details will be shared after confirmation"}</p><p className="mt-1 text-sm text-zinc-500">{shipText} · Delivery fee {done.deliveryFeeCents?fmt(done.deliveryFeeCents):"Free"} paid with your order</p><Link href={done.trackPath||`/track?order=${done.id}`}><Button className="mt-5">Track your order</Button></Link><p className="mt-3 text-xs text-zinc-500">Save your Order ID — you can track delivery anytime, no account needed.</p></div>;
 const baseTotal=quote?.subtotalCents??total;
 const deliveryFee=quote?.deliveryFeeCents??null;
 const final=Math.round(baseTotal*(1-disc/100))+(deliveryFee||0);
 return <div className="mt-4 grid lg:grid-cols-[1fr_380px] gap-5"><section className="bg-white rounded-3xl border p-5 sm:p-6">
  <h1 className="text-xl font-black">Checkout</h1>
  <p className="mt-1 text-sm font-semibold text-zinc-500">Guest checkout — no account or sign-up needed. Just your delivery details.</p>
  <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] font-black text-zinc-600">
   <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1.5"><ShieldCheck size={14} className="text-violet-600"/>Secure prepaid payment</span>
   <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1.5"><PackageSearch size={14} className="text-violet-600"/>Track with Order ID</span>
   <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1.5"><RotateCcw size={14} className="text-violet-600"/>Reship or refund if wrong/damaged</span>
  </div>
  <ol className="mt-3 flex items-center gap-1.5 text-[11px] font-black" aria-label="Checkout steps">
   <li className="inline-flex items-center gap-1.5"><span className="h-6 w-6 grid place-items-center rounded-full grad text-white">1</span>Cart</li>
   <li className="h-px flex-1 bg-violet-100" aria-hidden="true"/>
   <li className="inline-flex items-center gap-1.5"><span className="h-6 w-6 grid place-items-center rounded-full grad text-white">2</span>Details</li>
   <li className="h-px flex-1 bg-violet-100" aria-hidden="true"/>
   <li className="inline-flex items-center gap-1.5 text-zinc-500"><span className="h-6 w-6 grid place-items-center rounded-full bg-violet-50 text-violet-700">3</span>Payment</li>
  </ol>
  {cart.length===0?<p className="py-10 text-zinc-500">Your cart is empty. <Link className="underline font-semibold" href="/">Continue shopping</Link></p>:cart.map((i:any)=><div key={`${i.id}|${i.skuId||""}`} className="flex gap-3 border-t py-3 items-center"><img src={thumb(i.imageUrl,160)} alt="" loading="lazy" decoding="async" className="w-16 h-16 rounded-xl object-cover"/><div className="flex-1 min-w-0"><p className="font-semibold text-sm line-clamp-2">{i.name}</p>{i.variantLabel&&<p className="text-xs text-zinc-500">{i.variantLabel}</p>}
 <div className="mt-1 flex items-center gap-2"><div className="flex items-center border rounded-full text-sm">
  <button type="button" className="w-9 h-9" aria-label="Decrease" onClick={()=>setQty(i,i.qty-1)}>−</button>
  <span className="w-6 text-center font-bold">{i.qty}</span>
  <button type="button" className="w-9 h-9" aria-label="Increase" onClick={()=>setQty(i,i.qty+1)}>+</button></div>
 <span className="text-xs text-zinc-500">{fmt(i.priceCents)} each</span></div></div><b>{fmt(i.priceCents*i.qty)}</b><button aria-label="Remove" onClick={()=>remove(i)}><Trash2 size={18} className="text-zinc-400"/></button></div>)}
  {cart.length>0&&<form className="mt-6 grid gap-3 sm:grid-cols-2" onSubmit={async e=>{e.preventDefault(); if(busy)return;
   const fe:Record<string,string>={};
   if(f.name.trim().length<2)fe.name="Please enter your full name";
   if(!/^[+()\d][\d\s()+-]{6,19}$/.test(f.phone.trim()))fe.phone="Please enter a valid phone number";
   if(f.address.trim().length<8)fe.address="Please enter your complete delivery address";
   if(f.city.trim().length<2)fe.city="Please enter your city";
   setFieldErr(fe);
   if(Object.keys(fe).length){setErr("Please fix the highlighted fields.");return;}
   if(!pay){setErr("Please choose a payment method first.");return;}
   setBusy(true); setErr(""); const endpoint=pay==="paypal"?"/api/checkout/paypal":pay==="twocheckout"?"/api/checkout/twocheckout":pay==="card"?"/api/checkout/stripe":"/api/orders"; const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...f,payment:pay,items:cart})}); const d=await r.json().catch(()=>({})); if(r.ok&&pay!=="bank"&&d.url){setCart([]); window.location.href=d.url;}else if(r.ok){setDone(d.order);
     try{ const prev=JSON.parse(localStorage.getItem("ms-my-orders")||"[]");
       localStorage.setItem("ms-my-orders",JSON.stringify(
         [{id:d.order.id,totalCents:d.order.totalCents,at:new Date().toISOString(),
           items:cart.map((i:any)=>({id:i.id,name:i.name,priceCents:i.priceCents,imageUrl:i.imageUrl,qty:i.qty,skuId:i.skuId,variantLabel:i.variantLabel}))},
          ...prev.filter((x:any)=>x.id!==d.order.id)].slice(0,10)));
       if(saveAddr){ const addr={name:f.name,phone:f.phone,address:f.address,city:f.city,country:f.country};
         const list=[addr,...savedAddr.filter((a:any)=>a.address!==addr.address||a.phone!==addr.phone)].slice(0,5);
         localStorage.setItem("ms-addresses",JSON.stringify(list)); }
     }catch{}
     setCart([]);}else{setErr(d.error||"Order failed. Please try again.");setBusy(false);}}}>
   <h2 className="font-bold text-sm sm:col-span-2">Delivery details</h2>
   {savedAddr.length>0&&<div className="sm:col-span-2 flex gap-2 overflow-x-auto no-scrollbar">
    {savedAddr.map((a:any,i:number)=><span key={i}
     className="relative shrink-0 border border-violet-100 rounded-2xl max-w-[220px]">
     <button type="button" onClick={()=>setF(prev=>({...prev,...a}))}
      className="text-left px-3 py-2 text-xs w-full">
      <b className="block">{a.name}{i===0?" · Last used":""}</b>
      <span className="text-zinc-500 line-clamp-1">{a.address}, {a.city}</span>
     </button>
     <button type="button" aria-label="Delete saved address"
      onClick={()=>{ const list=savedAddr.filter((_:any,x:number)=>x!==i);
        setSavedAddr(list);
        try{ localStorage.setItem("ms-addresses",JSON.stringify(list)); }catch{} }}
      className="absolute top-1 right-1 text-zinc-400 p-1"><X size={13}/></button>
    </span>)}
   </div>}
   <input required id="co-name" name="name" autoComplete="name" aria-label="Full name" placeholder="Full name" value={f.name} onChange={e=>setF({...f,name:e.target.value})} aria-invalid={!!fieldErr.name} className={`h-12 rounded-xl border px-3 ${fieldErr.name?"border-red-400 bg-red-50":""}`}/>
   <input required id="co-phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" aria-label="Phone or WhatsApp number" placeholder="Phone / WhatsApp" value={f.phone} onChange={e=>setF({...f,phone:e.target.value})} aria-invalid={!!fieldErr.phone} className={`h-12 rounded-xl border px-3 ${fieldErr.phone?"border-red-400 bg-red-50":""}`}/>
   <input required id="co-address" name="address" autoComplete="street-address" aria-label="Delivery address" placeholder="Address" value={f.address} onChange={e=>setF({...f,address:e.target.value})} aria-invalid={!!fieldErr.address} className={`h-12 rounded-xl border px-3 sm:col-span-2 ${fieldErr.address?"border-red-400 bg-red-50":""}`}/>
   <input id="co-city" name="city" autoComplete="address-level2" aria-label="City" placeholder="City" value={f.city} onChange={e=>setF({...f,city:e.target.value})} aria-invalid={!!fieldErr.city} className={`h-12 rounded-xl border px-3 ${fieldErr.city?"border-red-400 bg-red-50":""}`}/>
   <select id="co-country" name="country" autoComplete="country" aria-label="Delivery country" value={f.country} onChange={e=>setF({...f,country:e.target.value})} className="h-12 rounded-xl border px-3">
    {COUNTRIES.map(([c,n])=><option key={c} value={c}>{n}</option>)}
   </select>
   {coupons.length>0&&coupons[0].percent>disc&&<div className="sm:col-span-2 flex items-center gap-2.5 bg-emerald-50 border border-emerald-200 rounded-2xl px-3.5 py-3 text-sm">
    <TicketPercent size={20} className="text-emerald-600 shrink-0"/>
    <span className="flex-1 min-w-0">Best coupon for you: <b>{coupons[0].code}</b> — {coupons[0].percent}% off
     {baseTotal>0&&<> (you save <b>{fmt(Math.round(baseTotal*coupons[0].percent/100))}</b>)</>}</span>
    <Button type="button" size="sm" onClick={()=>{ setF(prev=>({...prev,coupon:coupons[0].code}));
      setDisc(coupons[0].percent); setErr(""); }}>Apply</Button>
   </div>}
   {coupons.length>1&&<div className="sm:col-span-2 flex gap-1.5 flex-wrap">
    {coupons.slice(1,5).map((c:any)=><button key={c.code} type="button"
     onClick={()=>{ setF(prev=>({...prev,coupon:c.code})); setDisc(c.percent); setErr(""); }}
     className="text-xs font-bold border border-violet-100 rounded-full px-3 py-1.5">
     {c.code} · {c.percent}% off</button>)}
   </div>}
   <div className="flex gap-2"><input aria-label="Coupon code" placeholder="Coupon code" value={f.coupon} onChange={e=>setF({...f,coupon:e.target.value})} className="h-11 flex-1 rounded-xl border px-3 uppercase"/>
   <Button type="button" variant="outline" onClick={async()=>{const r=await fetch("/api/coupons",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:f.coupon})}); const d=await r.json(); if(r.ok){setDisc(d.percent);setErr("");}else{setDisc(0);setErr("Invalid coupon");}}}>Apply</Button></div>
   <textarea aria-label="Order note (optional)" placeholder="Order note (optional) — e.g. call before delivery" value={f.note} maxLength={300}
    onChange={e=>setF({...f,note:e.target.value})} className="rounded-xl border px-3 py-2 sm:col-span-2"/>
   <fieldset className="sm:col-span-2 border border-violet-100 rounded-2xl p-3.5 grid gap-2.5">
    <label className="flex items-center gap-2 text-sm font-black">
     <input type="checkbox" checked={f.gift}
      onChange={e=>setF({...f,gift:e.target.checked})} className="accent-violet-600"/>
     <Gift size={17} className="text-violet-600"/>{t("giftOrder")}</label>
    {f.gift&&<>
     <input aria-label={t("giftRecipient")} placeholder={t("giftRecipient")}
      value={f.giftRecipient} maxLength={120}
      onChange={e=>setF({...f,giftRecipient:e.target.value})}
      className="h-11 rounded-xl border px-3"/>
     <textarea aria-label={t("giftMessage")} placeholder={t("giftMessage")}
      value={f.giftMessage} maxLength={300}
      onChange={e=>setF({...f,giftMessage:e.target.value})}
      className="rounded-xl border px-3 py-2"/>
     <label className="flex items-center gap-2 text-sm font-medium">
      <input type="checkbox" checked={f.giftHidePrices}
       onChange={e=>setF({...f,giftHidePrices:e.target.checked})}
       className="accent-violet-600"/>{t("giftHidePrices")}</label>
     <p className="text-xs text-zinc-500">{t("giftNote")}</p>
    </>}
   </fieldset>
   <label className="sm:col-span-2 flex items-center gap-2 text-sm font-medium">
    <input type="checkbox" checked={saveAddr} onChange={e=>setSaveAddr(e.target.checked)} className="accent-violet-600"/>
    Save this address on this device for next time</label>
   <fieldset className="sm:col-span-2 grid gap-2 mt-2"><legend className="font-bold text-sm mb-1">Payment method</legend>
    {!methods&&<p className="text-sm text-zinc-500 border rounded-2xl p-4">Loading payment methods…</p>}
    {methods?.paypal&&<label className={`flex items-center gap-3 border rounded-2xl p-4 cursor-pointer ${pay==="paypal"?"border-violet-500 bg-violet-50":""}`}><input type="radio" name="pay" checked={pay==="paypal"} onChange={()=>setPay("paypal")} className="accent-violet-600"/><Wallet className="text-violet-600"/><span><b>PayPal</b><span className="block text-xs text-zinc-500">Pay with PayPal balance, bank or card — confirmed right away, all countries</span></span></label>}
    {methods?.twocheckout&&<label className={`flex items-center gap-3 border rounded-2xl p-4 cursor-pointer ${pay==="twocheckout"?"border-violet-500 bg-violet-50":""}`}><input type="radio" name="pay" checked={pay==="twocheckout"} onChange={()=>setPay("twocheckout")} className="accent-violet-600"/><CreditCard className="text-violet-600"/><span><b>Card payment</b><span className="block text-xs text-zinc-500">Visa, Mastercard and more via secure hosted checkout — all countries</span></span></label>}
    {methods?.stripe&&<label className={`flex items-center gap-3 border rounded-2xl p-4 cursor-pointer ${pay==="card"?"border-violet-500 bg-violet-50":""}`}><input type="radio" name="pay" checked={pay==="card"} onChange={()=>setPay("card")} className="accent-violet-600"/><CreditCard className="text-violet-600"/><span><b>Card payment</b><span className="block text-xs text-zinc-500">Pay securely by debit or credit card — your order is confirmed right away</span></span></label>}
    {methods?.bank&&<label className={`flex items-center gap-3 border rounded-2xl p-4 cursor-pointer ${pay==="bank"?"border-violet-500 bg-violet-50":""}`}><input type="radio" name="pay" checked={pay==="bank"} onChange={()=>setPay("bank")} className="accent-violet-600"/><Landmark className="text-violet-600"/><span><b>Bank transfer</b><span className="block text-xs text-zinc-500">Prepaid — details shared after order confirmation, order ships once payment arrives</span></span></label>}
   </fieldset>
   {Object.values(fieldErr).length>0&&<ul className="text-sm text-red-600 sm:col-span-2 list-disc pl-5">{Object.values(fieldErr).map((m,i)=><li key={i}>{m}</li>)}</ul>}
   <p className="text-xs text-zinc-500 sm:col-span-2">All orders are prepaid — Cash on Delivery is not available, as your parcel ships directly to you.</p>
   {err&&<p role="alert" className="text-sm text-red-600 sm:col-span-2">{err}</p>}
   <Button size="lg" className="sm:col-span-2" disabled={!cart.length||!pay||busy}>{busy?"Processing…":pay==="paypal"?"Pay with PayPal":pay==="twocheckout"||pay==="card"?"Pay by card":"Place order"} · {fmt(final)}</Button>
  </form>}</section>
  <aside className="bg-zinc-900 text-white rounded-3xl p-5 sm:p-6 h-fit lg:sticky lg:top-4"><h2 className="font-black">Order summary</h2>
  {cart.length>0&&<div className="mt-3 space-y-2 text-sm border-b border-white/15 pb-3">{cart.map((i:any)=>
   <p key={`${i.id}|${i.skuId||""}`} className="flex justify-between gap-3"><span className="line-clamp-1 text-white/80">{i.name} × {i.qty}</span><b>{fmt(i.priceCents*i.qty)}</b></p>)}</div>}<div className="mt-3 space-y-2 text-sm"><p className="flex justify-between"><span>Subtotal</span><b>{fmt(baseTotal)}</b></p>{disc>0&&<p className="flex justify-between text-emerald-300"><span>Coupon −{disc}%</span><b>−{fmt(baseTotal-final)}</b></p>}<p className="flex justify-between"><span>Delivery fee to {f.country}{quote?.deliveryFeeEstimated?" (estimated)":""}</span><b className={deliveryFee===0?"text-emerald-300":""}>{quoteLoading&&deliveryFee==null?"Checking…":deliveryFee==null?"At checkout":deliveryFee===0?"Free":fmt(deliveryFee)}</b></p>{cart.length>0&&<p className="text-xs text-white/60">{shipText}</p>}{quoteLoading&&<p className="text-xs text-white/60">Checking actual delivery fee for your country…</p>}
 {quote?.priceChanged&&<p className="text-xs bg-amber-400/20 border border-amber-300/40 rounded-xl p-2.5 text-amber-100">Product price updated for {quote.countryName}: {fmt(quote.cartTotalCents)} → <b>{fmt(quote.subtotalCents)}</b>. Delivery fee is added separately below.</p>}
 {quote&&!quote.priceChanged&&<p className="text-xs text-white/60">Delivery fee for {quote.countryName} is added to your order total{quote.deliveryFeeEstimated?" (estimated — supplier fee not verified yet)":""}.</p>}<p className="flex justify-between border-t border-white/15 pt-2 text-base"><span>Total</span><b>{fmt(final)}</b></p>
 {currency!=="USD"&&<p className="text-xs text-white/60">Shown in {currency}{fxStale?" (rate may be a few days old)":""} — you pay <b className="text-white">{fmtUsd(final)} USD</b> at checkout. Delivery fee included in total above; customs duty, if charged by your country, is yours.</p>}
 </div></aside></div>;
}
