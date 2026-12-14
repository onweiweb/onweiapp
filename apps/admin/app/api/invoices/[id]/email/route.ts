import { sendInvoiceEmail } from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";

// Email the invoice or credit note to the customer again.
export const POST = defineAdminRoute<never, { id: string }>(
  { permission: "invoice:manage" },
  async ({ params }) => {
    const sent = await sendInvoiceEmail(params.id);
    return sent
      ? NextResponse.json({ ok: true })
      : NextResponse.json(
          {
            ok: false,
            error:
              "Couldn't send it. The customer may have no email address on file.",
          },
          { status: 400 },
        );
  },
);
