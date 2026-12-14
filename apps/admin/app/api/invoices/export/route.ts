import { exportHsnSummaryCsv, exportInvoicesCsv } from "@onwei/core";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { invoiceFiltersFrom } from "../../../invoices/_filters";

// CSV of the invoices matching the page's filters, or (?kind=hsn) the HSN
// summary the accountant needs for the GST return.
export const GET = defineAdminRoute(
  { permission: "order:view" },
  async ({ request }) => {
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const filters = invoiceFiltersFrom(params);
    const hsn = params.kind === "hsn";
    const csv = hsn
      ? await exportHsnSummaryCsv(filters)
      : await exportInvoicesCsv(filters);
    const name = `${hsn ? "hsn-summary" : filters.type === "CREDIT_NOTE" ? "credit-notes" : "invoices"}-${new Date().toISOString().slice(0, 10)}.csv`;
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
      },
    });
  },
);
