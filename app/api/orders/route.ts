import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/db";
import { listOrders } from "@/lib/orders";
import { createOrder, publicOrder } from "@/lib/createOrder";

// Bank-transfer order (prepaid). Card payment /api/checkout/stripe se jata hai.
// Cash on Delivery nahi hai: supplier direct customer ko bhejta hai, rider
// hamare liye cash collect nahi karta — is liye sab prepaid hai.
export async function POST(req: Request) {
  let b: any; try { b = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  if (b?.payment !== "bank")
    return NextResponse.json(
      { error: "Please choose Card or Bank transfer — orders are prepaid." },
      { status: 400 });
  const { order, error, status } = await createOrder(b, "bank");
  if (!order) return NextResponse.json({ error }, { status: status || 400 });
  return NextResponse.json({ order: publicOrder(order) });
}

// Admin ke liye orders list (D1/file) — customer PII sirf admin password ke peeche.
export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ orders: await listOrders() });
}
