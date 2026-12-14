import { customerInvoicePdf } from "@onwei/core";
import { NextResponse } from "next/server";
import { customerIdFrom } from "../../../_lib/requestAuth";

// A customer's own invoice as a PDF (My Account, order page). Drawn from the
// saved copy on each download; only the order's owner can open it.
export async function GET(request: Request) {
  const customerId = await customerIdFrom(request);
  if (!customerId)
    return NextResponse.json({ ok: false, error: "SIGN_IN" }, { status: 401 });
  const order = new URL(request.url).searchParams.get("order")?.trim();
  if (!order || order.length > 40)
    return NextResponse.json({ ok: false }, { status: 400 });
  const file = await customerInvoicePdf(customerId, order).catch((error) => {
    console.error("[invoice] customer download failed", order, error);
    return null;
  });
  if (!file) return NextResponse.json({ ok: false }, { status: 404 });
  return new Response(Buffer.from(file.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
