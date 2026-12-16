/** The time window in a link: last N days, or one day ("2026-12-16"). */
export interface RangeParams {
  days: number;
  day?: string | null;
}

function rangeParams(range: RangeParams): URLSearchParams {
  const params = new URLSearchParams({ days: String(range.days) });
  if (range.day) params.set("day", range.day);
  return params;
}

export function hrefFor(range: RangeParams, type?: string, path?: string) {
  const params = rangeParams(range);
  if (type) params.set("type", type);
  if (path) params.set("path", path);
  return `/analytics?${params.toString()}`;
}

/** The Shop and journeys view, keeping the time range. */
export function shopHref(range: RangeParams, split?: string) {
  const params = rangeParams(range);
  params.set("view", "shop");
  if (split && split !== "none") params.set("split", split);
  return `/analytics?${params.toString()}`;
}
