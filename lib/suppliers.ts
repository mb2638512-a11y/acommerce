import crypto from "crypto"; import { readKeys } from "./db";
// Real supplier API clients. Keys are pasted by the owner in Admin and stored server-side only.
export const SUPPLIERS = ["printful","printify","cj","aliexpress"] as const;
export type Supplier = typeof SUPPLIERS[number];
async function j(url:string, init:RequestInit){ const r = await fetch(url, init); const t = await r.text(); let d:any; try{d=JSON.parse(t)}catch{d={raw:t.slice(0,300)}} return {status:r.status, ok:r.ok, data:d}; }
export async function testSupplier(s:Supplier){
  const k = readKeys()[s] || {};
  if (s==="printful"){ if(!k.apiKey) return {supplier:s,connected:false,error:"No API key saved"}; const r=await j("https://api.printful.com/stores",{headers:{Authorization:`Bearer ${k.apiKey}`}}); return {supplier:s,connected:r.ok,status:r.status,detail:r.ok?`${r.data?.result?.length??0} store(s)`:"Printful rejected the key"}; }
  if (s==="printify"){ if(!k.apiKey) return {supplier:s,connected:false,error:"No API key saved"}; const r=await j("https://api.printify.com/v1/shops.json",{headers:{Authorization:`Bearer ${k.apiKey}`}}); return {supplier:s,connected:r.ok,status:r.status,detail:r.ok?`${Array.isArray(r.data)?r.data.length:0} shop(s)`:"Printify rejected the key"}; }
  if (s==="cj"){ if(!k.apiKey) return {supplier:s,connected:false,error:"No API key saved"}; const r=await j("https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({apiKey:k.apiKey})}); return {supplier:s,connected:!!r.data?.data?.accessToken,status:r.status,detail:r.data?.message||""}; }
  // AliExpress Dropshipping (signed TOP API)
  if(!k.appKey||!k.appSecret) return {supplier:s,connected:false,error:"App Key/Secret not saved"};
  const params:Record<string,string>={method:"aliexpress.ds.product.get",app_key:k.appKey,timestamp:new Date().toISOString().slice(0,19).replace("T"," "),format:"json",v:"2.0",sign_method:"md5",product_id:"1005000000000000",...(k.accessToken?{session:k.accessToken}:{})};
  const base=Object.keys(params).sort().map(x=>x+params[x]).join("");
  params.sign=crypto.createHash("md5").update(k.appSecret+base+k.appSecret).digest("hex").toUpperCase();
  const r=await j("https://api-sg.aliexpress.com/sync?"+new URLSearchParams(params),{});
  const err=r.data?.error_response; return {supplier:s,connected:!err||err.code!=="InvalidAppKey",status:r.status,detail:err?`${err.code}: ${err.msg}`:"AliExpress API reachable"};
}
export async function searchSupplier(s:Supplier,q:string){
  const k=readKeys()[s]||{};
  if(s==="printful"&&k.apiKey){ const r=await j("https://api.printful.com/products",{headers:{Authorization:`Bearer ${k.apiKey}`}}); const list=(r.data?.result||[]).filter((p:any)=>p.title?.toLowerCase().includes(q.toLowerCase())).slice(0,20); return list.map((p:any)=>({supplier:s,externalId:String(p.id),name:p.title,imageUrl:p.image,priceCents:0})); }
  if(s==="printify"&&k.apiKey){ const shops=await j("https://api.printify.com/v1/shops.json",{headers:{Authorization:`Bearer ${k.apiKey}`}}); const shopId=Array.isArray(shops.data)?shops.data[0]?.id:null; if(!shopId) return []; const r=await j(`https://api.printify.com/v1/shops/${shopId}/products.json?limit=50`,{headers:{Authorization:`Bearer ${k.apiKey}`}}); return (r.data?.data||[]).filter((p:any)=>p.title?.toLowerCase().includes(q.toLowerCase())).slice(0,20).map((p:any)=>({supplier:s,externalId:p.id,name:p.title,imageUrl:p.images?.[0]?.src||"",priceCents:p.variants?.[0]?.price||0})); }
  return [];
}

// ---- Full sync: pull every connected supplier's catalog into Museshop (one place) ----
import { readDB, writeDB, type Product } from "./db";
function upsert(items: Partial<Product>[], supplier: string) {
  const db = readDB(); let added = 0, updated = 0;
  for (const it of items) {
    if (!it.externalId || !it.name) continue;
    const id = `${supplier}-${it.externalId}`;
    const cost = it.costCents || 0;
    const markup = readKeys()[supplier]?.markupPercent ?? db.profitPercent;
    const row: Product = { id, name: it.name, description: it.description || it.name, category: it.category || supplier, costCents: cost,
      priceCents: cost ? Math.round(cost * (1 + markup / 100)) : (it.priceCents || 0), compareAtCents: 0, stock: it.stock ?? 99,
      sku: it.sku || id.toUpperCase(), imageUrl: it.imageUrl || "", rating: it.rating || 4.5, source: supplier, externalId: it.externalId, active: (it as any).active ?? true };
    row.compareAtCents = Math.round(row.priceCents * 1.25);
    const i = db.products.findIndex(p => p.id === id);
    if (i >= 0) { db.products[i] = { ...db.products[i], ...row }; updated++; } else { db.products.push(row); added++; }
  }
  db.syncLogs.unshift({ supplier, message: `Sync: ${added} added, ${updated} updated`, at: new Date().toISOString() });
  writeDB(db); return { supplier, added, updated, total: db.products.length };
}
export async function syncSupplier(s: Supplier) {
  const k = readKeys()[s] || {};
  if (s === "printful") {
    // Full public catalog (category 277 = All products) with real variant
    // costs — works before Boss pastes his key; key adds order push later.
    const cats = await j("https://api.printful.com/categories", {});
    const catTitle = new Map<number,string>((cats.data?.result?.categories || []).map((c: any) => [c.id, c.title]));
    const all = await j("https://api.printful.com/products?category_id=277", {});
    const list = (all.data?.result || []).filter((p: any) => !p.is_discontinued);
    if (!list.length) return { supplier: s, connected: false, error: "Printful catalog unreachable" };
    const items: Partial<Product>[] = [];
    let i = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (i < list.length) {
        const p = list[i++];
        const d = await j(`https://api.printful.com/products/${p.id}`, {});
        const variants = (d.data?.result?.variants || []).filter((v: any) => parseFloat(v.price) > 0);
        if (!variants.length) continue;
        items.push({ externalId: String(p.id), name: p.title, description: (p.description || p.title).replace(/<[^>]+>/g, "").slice(0, 600),
          category: catTitle.get(p.main_category_id) || "Print-on-Demand", imageUrl: p.image,
          costCents: Math.round(Math.min(...variants.map((v: any) => parseFloat(v.price))) * 100) });
      }
    }));
    return { connected: true, detail: `Printful catalog ${items.length} priced products synced`, ...upsert(items, s) };
  }
  if (s === "printify") {
    if (k.apiKey) {
      // Boss's own shop products carry real cost/price — sync those active.
      const shops = await j("https://api.printify.com/v1/shops.json", { headers: { Authorization: `Bearer ${k.apiKey}` } });
      const items: Partial<Product>[] = [];
      for (const shop of (Array.isArray(shops.data) ? shops.data : [])) {
        for (let page = 1; page <= 100; page++) {
          const r = await j(`https://api.printify.com/v1/shops/${shop.id}/products.json?limit=50&page=${page}`, { headers: { Authorization: `Bearer ${k.apiKey}` } });
          const list = r.data?.data || []; if (!list.length) break;
          for (const p of list) items.push({ externalId: p.id, name: p.title, description: (p.description || p.title).replace(/<[^>]+>/g, ""), category: "printify", imageUrl: p.images?.[0]?.src || "", costCents: p.variants?.[0]?.cost || 0, priceCents: p.variants?.[0]?.price || 0 });
          if (list.length < 50) break;
        }
      }
      if (items.length) return { connected: true, detail: `Printify shop ${items.length} products synced`, ...upsert(items, s) };
    }
    // No key / empty shop: import the full public blueprint catalog.
    // Printify publishes no blueprint cost, so these stay inactive at
    // price 0 (no invented price) until Boss's key + shop sync prices them.
    const r = await j("https://api.printify.com/v1/catalog/blueprints.json", {});
    const list = Array.isArray(r.data) ? r.data : [];
    if (!list.length) return { supplier: s, connected: false, error: "Printify catalog unreachable" };
    const items = list.map((b: any) => ({ externalId: String(b.id), name: b.brand ? `${b.title} — ${b.brand}` : b.title,
      description: (b.description || b.title).replace(/<[^>]+>/g, "").slice(0, 600), category: "Print-on-Demand",
      imageUrl: b.images?.[0] || "", costCents: 0, priceCents: 0, stock: 0, active: false } as Partial<Product>));
    return { connected: !!k.apiKey, detail: `Printify catalog ${items.length} blueprints imported (inactive — cost needs Boss key/shop)`, ...upsert(items, s) };
  }
  if (s === "cj") {
    if (!k.apiKey) return { supplier: s, connected: false, error: "No API key saved" };
    const auth = await j("https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apiKey: k.apiKey }) });
    const token = auth.data?.data?.accessToken; if (!token) return { supplier: s, connected: false, error: auth.data?.message || "CJ auth failed" };
    const items: Partial<Product>[] = [];
    for (let page = 1; page <= 10; page++) {
      const r = await j(`https://developers.cjdropshipping.com/api2.0/v1/product/list?pageNum=${page}&pageSize=50`, { headers: { "CJ-Access-Token": token } });
      const list = r.data?.data?.list || []; if (!list.length) break;
      for (const p of list) items.push({ externalId: p.pid, name: p.productNameEn, category: p.categoryName || "cj", imageUrl: p.productImage, costCents: Math.round(parseFloat(p.sellPrice || "0") * 100) });
      if (list.length < 50) break;
    }
    return { connected: true, ...upsert(items, s) };
  }
  // AliExpress: catalog sync needs DS feed access; verify + report honestly
  const t = await testSupplier("aliexpress");
  return { ...t, note: t.connected ? "AliExpress connected — products Admin search se import honge (DS feed approval ke baad full auto-sync)" : undefined };
}
export async function syncAll() { const out = []; for (const s of SUPPLIERS) { try { out.push(await syncSupplier(s)); } catch (e: any) { out.push({ supplier: s, connected: false, error: String(e?.message || e) }); } } return out; }
export function importFound(found: any[]) { return upsert(found.map(f => ({ externalId: f.externalId, name: f.name, imageUrl: f.imageUrl, costCents: f.priceCents || 0, category: f.supplier })), found[0]?.supplier || "import"); }
