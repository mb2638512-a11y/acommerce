// Supplier product detail kabhi plain text/HTML, kabhi is JSON shape mein
// aata hai: {"version":"2.0.0","moduleList":[{"type":"text","data":
// {"content":"..."}}]}. Customer ko sirf asal text dikhana hai — raw JSON,
// image/module data ya HTML tags kabhi nahi.

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : " ";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : " ";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'");
}

function stripHtml(value: string): string {
  return decodeEntities(
    decodeEntities(value)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<\s*(?:br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

function textParts(value: unknown, depth = 0): string[] {
  if (depth > 8 || value === null || value === undefined) return [];

  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return [];
    if (text.startsWith("{") || text.startsWith("[")) {
      const parsed = parseJson(text);
      return parsed === undefined ? [] : textParts(parsed, depth + 1);
    }
    const clean = stripHtml(text);
    return clean ? [clean] : [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item) => textParts(item, depth + 1));
  }

  if (typeof value !== "object") return [];
  const record = value as Record<string, unknown>;

  if (Array.isArray(record.moduleList)) {
    return record.moduleList.flatMap((module) => {
      if (!module || typeof module !== "object") return [];
      const item = module as Record<string, unknown>;
      const type = String(item.type ?? "").toLowerCase();
      // Sirf text-bearing modules; image/video/unknown module data customer
      // description mein kabhi shamil nahi hoga.
      if (!/(?:^|[_-])?(?:text|html|rich[_-]?text)(?:$|[_-])?/.test(type)) return [];
      const data = item.data;
      if (typeof data === "string") return textParts(data, depth + 1);
      if (!data || typeof data !== "object") return [];
      const fields = data as Record<string, unknown>;
      return ["content", "text", "html", "value", "description"]
        .flatMap((key) => textParts(fields[key], depth + 1));
    });
  }

  // Kuch wrappers moduleList ko data/result/detail ke andar rakhte hain.
  // Sirf inhi raaston par aage badho taake version/URL jaisi fields text
  // samajh kar bahar na aa jayen.
  return ["content", "text", "html", "value", "data", "result", "detail", "description"]
    .flatMap((key) => textParts(record[key], depth + 1));
}

function isUsefulText(value: string): boolean {
  if (!value) return false;
  // Malformed/partial JSON kabhi customer ko na dikhe.
  if (/\{\s*"(?:version|moduleList|type|data|content)"\s*:/.test(value)) return false;
  if (/^\s*[\[{]/.test(value) && /"(?:moduleList|version)"\s*:/.test(value)) return false;
  // Sirf punctuation/version/number jaisi garbage description bhi nahi.
  return (value.match(/[\p{L}\p{N}]/gu) || []).length >= 3;
}

export function cleanProductDescription(raw: unknown, fallback = ""): string {
  const safeFallback = stripHtml(String(fallback || "")).slice(0, 1500);
  let candidate = textParts(raw).join(" ").replace(/\s+/g, " ").trim();

  // Plain text/HTML description moduleList ke baghair bhi aa sakti hai.
  // JSON-looking string yahan dobara istemal nahi hogi: upar parse ho kar
  // text na mila ho to woh garbage hai, raw JSON nahi dikhana.
  if (!candidate && typeof raw === "string") {
    const text = raw.trim();
    if (text && !text.startsWith("{") && !text.startsWith("[")) {
      candidate = stripHtml(text);
    }
  }

  candidate = candidate.slice(0, 1500).trim();
  return isUsefulText(candidate) ? candidate : safeFallback;
}
