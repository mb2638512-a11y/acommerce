// Data Saver auto net tracking — Boss ka rule: net 1.5 Mbps se neeche ho to
// halka mode ON, upar ho to OFF. Baar baar on/off na ho is liye OFF ke liye
// 2 Mbps se upar jana lazmi hai (hysteresis), 1.5–2 Mbps ke darmiyan jo
// halat hai wahi rehti hai.
export const SLOW_KBPS = 1500;
export const FAST_KBPS = 2000;

// Asal load se speed: bytes aur milliseconds se Kbps.
export const kbpsFrom = (bytes: number, ms: number) =>
  ms > 0 && bytes > 0 ? (bytes * 8) / ms : 0;

// Sirf download wala hissa gino: pehla byte aane tak ka waqt (latency/TTFB)
// speed nahi hai. Chhoti file par latency shamil karne se tez net bhi sust
// lagta hai, is liye responseStart se responseEnd tak ka waqt lete hain.
export const transferKbps = (bytes: number, responseStart: number, responseEnd: number) =>
  kbpsFrom(bytes, responseEnd - responseStart);

// Naya sample purane andaze mein milao. Parallel loads mein har file ki apni
// speed kul speed se kam dikhti hai, is liye tez sample ko zyada wazan,
// sust sample ko kam — warna ache net par bhi ghalat ON ho jayega.
export const blendKbps = (prev: number | null, sample: number) => {
  if (!sample || !isFinite(sample)) return prev;
  const s = Math.min(100_000, Math.max(10, sample));
  if (!prev) return s;
  return s > prev ? prev * 0.4 + s * 0.6 : prev * 0.85 + s * 0.15;
};

// effectiveType se andaza jab downlink/sample na ho. 4g ka matlab tez bhi ho
// sakta hai aur sust bhi, is liye 4g par andaza nahi — probe/sample decide karega.
export const kbpsFromType = (t?: string): number | null =>
  t === "slow-2g" ? 50 : t === "2g" ? 100 : t === "3g" ? 400 : null;

// Auto halat ka faisla. null = abhi pata nahi, halat na badlo.
export function decideSaver(
  current: boolean,
  kbps: number | null,
  saveData = false,
): boolean | null {
  if (saveData) return true; // browser/OS ka apna Data Saver on hai
  if (kbps === null || !isFinite(kbps)) return null;
  if (kbps < SLOW_KBPS) return true;
  if (kbps > FAST_KBPS) return false;
  return current; // darmiyan wali range: jo hai wahi rahe
}
