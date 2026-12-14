import {
  filterDate,
  filterOneOf,
  filterQuery,
  filterText,
  type InvoiceFilters,
} from "@onwei/core";

/** Reads the list filters from the page's (or CSV link's) query string. */
export function invoiceFiltersFrom(
  params: Record<string, string | undefined>,
): InvoiceFilters {
  return {
    type: params.tab === "credit" ? "CREDIT_NOTE" : "INVOICE",
    search: filterText(params.q),
    supply: filterOneOf(params.supply, ["same", "other"]),
    warnings: filterOneOf(params.warnings, ["yes"]),
    from: filterDate(params.from),
    to: filterDate(params.to),
  };
}

/** The same filters back as a query string (pager and CSV links). */
export function invoiceFilterQuery(filters: InvoiceFilters): string {
  return filterQuery({
    tab: filters.type === "CREDIT_NOTE" ? "credit" : undefined,
    q: filters.search,
    supply: filters.supply,
    warnings: filters.warnings,
    from: filters.from,
    to: filters.to,
  });
}
