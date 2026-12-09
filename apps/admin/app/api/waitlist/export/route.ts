import { exportWaitlistEntriesToCsv } from "@onwei/core";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { memberFiltersFrom } from "../../../insiders/_memberFilters";

export const GET = defineAdminRoute(
  { permission: "waitlist:view" },
  async ({ request }) => {
    // Only the rows matching the Members filters in the link.
    const url = new URL(request.url);
    const csv = await exportWaitlistEntriesToCsv(
      memberFiltersFrom(Object.fromEntries(url.searchParams)),
    );
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="waitlist-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  },
);
