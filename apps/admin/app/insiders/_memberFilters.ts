import {
  filterDate,
  filterOneOf,
  filterQuery,
  filterText,
  type WaitlistMemberFilters,
} from "@onwei/core";

/** Reads the Members filters from the page's (or CSV link's) query string. */
export function memberFiltersFrom(
  params: Record<string, string | undefined>,
): WaitlistMemberFilters {
  return {
    search: filterText(params.q),
    fitness: filterOneOf(params.fitness, ["low", "mid", "high", "none"]),
    linkSource: filterText(params.source, 60),
    address: filterOneOf(params.address, ["yes", "no"]),
    emails: filterOneOf(params.emails, ["on", "off"]),
    from: filterDate(params.from),
    to: filterDate(params.to),
  };
}

/** The same filters back as a query string (pager and CSV links). */
export function memberFilterQuery(filters: WaitlistMemberFilters): string {
  return filterQuery({
    q: filters.search,
    fitness: filters.fitness,
    source: filters.linkSource,
    address: filters.address,
    emails: filters.emails,
    from: filters.from,
    to: filters.to,
  });
}

export function hasMemberFilters(filters: WaitlistMemberFilters): boolean {
  return Object.values(filters).some(Boolean);
}
