// Museshop supported delivery countries + unki asal currency.
// Sirf yahi mulk auto-detect/checkout address/delivery mein hain — jo mulk yahan nahi,
// wahan delivery ka waada nahi kiya jata (fake worldwide nahi).
// Qeemat ka base USD hai (checkout USD), display mulk ki currency mein
// asal exchange rate se hota hai (lib/fx.ts).
export type CountryInfo = { code: string; name: string; currency: string; locale: string };

export const COUNTRY_INFO: CountryInfo[] = [
  { code: "PK", name: "Pakistan", currency: "PKR", locale: "en-PK" },
  { code: "US", name: "United States", currency: "USD", locale: "en-US" },
  { code: "GB", name: "United Kingdom", currency: "GBP", locale: "en-GB" },
  { code: "AE", name: "UAE", currency: "AED", locale: "en-AE" },
  { code: "SA", name: "Saudi Arabia", currency: "SAR", locale: "en-SA" },
  { code: "QA", name: "Qatar", currency: "QAR", locale: "en-QA" },
  { code: "KW", name: "Kuwait", currency: "KWD", locale: "en-KW" },
  { code: "CA", name: "Canada", currency: "CAD", locale: "en-CA" },
  { code: "AU", name: "Australia", currency: "AUD", locale: "en-AU" },
  { code: "NZ", name: "New Zealand", currency: "NZD", locale: "en-NZ" },
  { code: "DE", name: "Germany", currency: "EUR", locale: "de-DE" },
  { code: "FR", name: "France", currency: "EUR", locale: "fr-FR" },
  { code: "IT", name: "Italy", currency: "EUR", locale: "it-IT" },
  { code: "ES", name: "Spain", currency: "EUR", locale: "es-ES" },
  { code: "NL", name: "Netherlands", currency: "EUR", locale: "nl-NL" },
  { code: "BE", name: "Belgium", currency: "EUR", locale: "nl-BE" },
  { code: "SE", name: "Sweden", currency: "SEK", locale: "sv-SE" },
  { code: "NO", name: "Norway", currency: "NOK", locale: "nb-NO" },
  { code: "DK", name: "Denmark", currency: "DKK", locale: "da-DK" },
  { code: "FI", name: "Finland", currency: "EUR", locale: "fi-FI" },
  { code: "IE", name: "Ireland", currency: "EUR", locale: "en-IE" },
  { code: "PT", name: "Portugal", currency: "EUR", locale: "pt-PT" },
  { code: "PL", name: "Poland", currency: "PLN", locale: "pl-PL" },
  { code: "CH", name: "Switzerland", currency: "CHF", locale: "de-CH" },
  { code: "AT", name: "Austria", currency: "EUR", locale: "de-AT" },
  { code: "IN", name: "India", currency: "INR", locale: "en-IN" },
  { code: "BD", name: "Bangladesh", currency: "BDT", locale: "en-BD" },
  { code: "LK", name: "Sri Lanka", currency: "LKR", locale: "en-LK" },
  { code: "NP", name: "Nepal", currency: "NPR", locale: "en-NP" },
  { code: "TR", name: "Türkiye", currency: "TRY", locale: "tr-TR" },
  { code: "EG", name: "Egypt", currency: "EGP", locale: "en-EG" },
  { code: "ZA", name: "South Africa", currency: "ZAR", locale: "en-ZA" },
  { code: "NG", name: "Nigeria", currency: "NGN", locale: "en-NG" },
  { code: "KE", name: "Kenya", currency: "KES", locale: "en-KE" },
  { code: "MA", name: "Morocco", currency: "MAD", locale: "en-MA" },
  { code: "JP", name: "Japan", currency: "JPY", locale: "ja-JP" },
  { code: "KR", name: "South Korea", currency: "KRW", locale: "ko-KR" },
  { code: "SG", name: "Singapore", currency: "SGD", locale: "en-SG" },
  { code: "MY", name: "Malaysia", currency: "MYR", locale: "en-MY" },
  { code: "ID", name: "Indonesia", currency: "IDR", locale: "id-ID" },
  { code: "TH", name: "Thailand", currency: "THB", locale: "th-TH" },
  { code: "VN", name: "Vietnam", currency: "VND", locale: "vi-VN" },
  { code: "PH", name: "Philippines", currency: "PHP", locale: "en-PH" },
  { code: "BR", name: "Brazil", currency: "BRL", locale: "pt-BR" },
  { code: "MX", name: "Mexico", currency: "MXN", locale: "es-MX" },
  { code: "AR", name: "Argentina", currency: "ARS", locale: "es-AR" },
  { code: "CL", name: "Chile", currency: "CLP", locale: "es-CL" },
  { code: "CO", name: "Colombia", currency: "COP", locale: "es-CO" },
  { code: "PE", name: "Peru", currency: "PEN", locale: "es-PE" },
];

// Purani shape (checkout/product select) barkarar.
export const COUNTRIES: [string, string][] =
  COUNTRY_INFO.map(c => [c.code, c.name]);

const BY_CODE = new Map(COUNTRY_INFO.map(c => [c.code, c]));
export const DEFAULT_COUNTRY = "PK";

export function countryInfo(code?: string | null): CountryInfo {
  return BY_CODE.get(String(code || "").toUpperCase()) || BY_CODE.get(DEFAULT_COUNTRY)!;
}
export function isSupportedCountry(code?: string | null): boolean {
  return BY_CODE.has(String(code || "").toUpperCase());
}
// Request se mulk backend khud pehchanta hai: Cloudflare cf-ipcountry
// (visitor ka asal mulk) sab se pehle — user select nahi karta, koi
// option nahi. cf header na ho (local dev / cron warm) tab hi ?country=
// ya purani cookie fallback hai. Supported list se bahar ka mulk ho to
// default — fake delivery waada nahi.
export function countryFromRequest(req: Request): string {
  try {
    const detected = req.headers.get("cf-ipcountry") || "";
    if (isSupportedCountry(detected)) return detected.toUpperCase();
    const u = new URL(req.url);
    const q = u.searchParams.get("country");
    if (isSupportedCountry(q)) return String(q).toUpperCase();
    const cookie = req.headers.get("cookie") || "";
    const m = cookie.match(/(?:^|;\s*)ms_country=([A-Za-z]{2})/);
    if (m && isSupportedCountry(m[1])) return m[1].toUpperCase();
  } catch {}
  return DEFAULT_COUNTRY;
}
