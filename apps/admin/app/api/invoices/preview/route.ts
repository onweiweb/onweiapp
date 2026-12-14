import { previewInvoicePdf } from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";

// A preview PDF with today's settings: a sample order, or a real one with
// ?order=ONW1021. Saves nothing and uses no invoice number.
export const GET = defineAdminRoute(
  { permission: "order:view" },
  async ({ request }) => {
    const order = new URL(request.url).searchParams.get("order");
    const result = await previewInvoicePdf(order?.slice(0, 30) || null);
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.message },
        { status: 404 },
      );
    return new Response(Buffer.from(result.pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="invoice-preview.pdf"',
        "Cache-Control": "no-store",
      },
    });
  },
);
