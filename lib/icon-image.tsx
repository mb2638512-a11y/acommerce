// Premium Museshop icon runtime par banta hai (binary file repo mein nahi):
// gradient squircle + safed geometric M + dot, bilkul header logo jaisa.
// Android install icon PNG mangta hai — ye route wahi PNG deta hai.
import { ImageResponse } from "next/og";

export function museshopIcon(size: number, maskable = false) {
  const pad = maskable ? size * 0.1 : 0; // maskable safe zone
  const inner = size - pad * 2;
  return new ImageResponse(
    (
      <div style={{
        width: size, height: size, display: "flex",
        alignItems: "center", justifyContent: "center",
        background: maskable
          ? "linear-gradient(135deg,#7c3aed,#db2777 55%,#f59e0b)"
          : "transparent",
      }}>
        <div style={{
          width: inner, height: inner, display: "flex",
          alignItems: "center", justifyContent: "center",
          borderRadius: maskable ? 0 : inner * 0.25,
          background: "linear-gradient(135deg,#7c3aed,#db2777 55%,#f59e0b)",
        }}>
          <svg width={inner * 0.72} height={inner * 0.72} viewBox="0 0 512 512">
            <path d="M112 368V160l80 96 64-72 64 72 80-96v208" fill="none"
              stroke="#fff" strokeWidth="44" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="400" cy="112" r="26" fill="#fff" />
          </svg>
        </div>
      </div>
    ),
    {
      width: size, height: size,
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
    },
  );
}
