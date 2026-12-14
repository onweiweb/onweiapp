import {
  issueInvoice,
  sendInvoiceEmail,
  getInvoiceSettings,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";

// "Issue invoice" on the order page: makes the invoice now (or returns the
// one it already has) and emails it when the setting says so.
export const POST = defineAdminRoute<never, { id: string }>(
  { permission: "invoice:manage" },
  async ({ staff, params }) => {
    const result = await issueInvoice(params.id, staff.staffUserId);
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.message },
        { status: 400 },
      );
    let emailed = false;
    if (result.created && (await getInvoiceSettings()).emailInvoice)
      emailed = await sendInvoiceEmail(result.invoiceId);
    return NextResponse.json({ ok: true, number: result.number, emailed });
  },
);
