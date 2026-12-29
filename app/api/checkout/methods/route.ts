import { NextResponse } from "next/server";
import { paymentMethods } from "@/lib/payments";

// Checkout ko sirf ye batata hai konsa method available hai (boolean) —
// keys/secrets kabhi frontend ko nahi jate.
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json({ methods: paymentMethods() });
}
