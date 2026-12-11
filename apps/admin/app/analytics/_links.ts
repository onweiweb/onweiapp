export function hrefFor(days: number, type?: string, path?: string) {
  const params = new URLSearchParams({ days: String(days) });
  if (type) params.set("type", type);
  if (path) params.set("path", path);
  return `/analytics?${params.toString()}`;
}

/** The Shop and journeys view, keeping the time range. */
export function shopHref(days: number, split?: string) {
  const params = new URLSearchParams({ days: String(days), view: "shop" });
  if (split && split !== "none") params.set("split", split);
  return `/analytics?${params.toString()}`;
}
