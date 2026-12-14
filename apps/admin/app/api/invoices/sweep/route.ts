import { sweepInvoices } from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";

// "Check now": the same catch-up the daily job runs (missing invoices,
// credit notes for refunds, invoice emails that didn't go).
export const POST = defineAdminRoute(
  { permission: "invoice:manage" },
  async () => {
    const result = await sweepInvoices();
    return NextResponse.json({ ok: true, ...result });
  },
);
