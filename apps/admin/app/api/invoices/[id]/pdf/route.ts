import { invoicePdf } from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";

// Download an invoice or credit note (drawn from its saved copy).
export const GET = defineAdminRoute<never, { id: string }>(
  { permission: "order:view" },
  async ({ params }) => {
    const file = await invoicePdf(params.id);
    if (!file)
      return NextResponse.json(
        { ok: false, error: "Couldn't find that invoice." },
        { status: 404 },
      );
    return new Response(Buffer.from(file.pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${file.filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  },
);
