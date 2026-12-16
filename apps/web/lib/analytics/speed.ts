// Speed reports from real visitors (owner, 2026-12-11: signed-in shoppers on
// phones saw pages take 30s+ that lab tests never reproduce). Only slow
// cases are sent, so normal visits add no events.

/** Anything slower than this is reported. */
export const SLOW_MS = 3000;

/** The browser's guess at the connection, "unknown" where it can't tell. */
export function connectionType(): string {
  const connection = (
    navigator as Navigator & { connection?: { effectiveType?: string } }
  ).connection;
  return connection?.effectiveType ?? "unknown";
}

/**
 * The app the site is open inside, read from the browser's user agent:
 * "instagram", "facebook", another app's built-in browser ("webview"), or
 * "none" for a normal browser. Meta ad visitors land in Instagram's and
 * Facebook's own browsers, which PostHog reports as plain Chrome or Safari
 * (owner, 2026-12-15: faded-page complaints came from one).
 */
export function inAppBrowser(
  userAgent: string = typeof navigator === "undefined"
    ? ""
    : navigator.userAgent,
): "instagram" | "facebook" | "webview" | "none" {
  if (/Instagram/i.test(userAgent)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS|\[FB/i.test(userAgent)) return "facebook";
  // Android WebView marks itself "; wv)"; iOS apps' web views lack "Safari/".
  if (/; wv\)/.test(userAgent)) return "webview";
  if (/iPhone|iPad/.test(userAgent) && !/Safari\//.test(userAgent)) {
    return "webview";
  }
  return "none";
}

/**
 * Where a slow page change spent its time (owner, 2026-12-17: a Pixel 7a
 * waited seconds after a tap while lab tests took under a second):
 * - dataMs: tap to the page's data arriving (null: still waiting, or it came
 *   from the prefetch cache, see `prefetched`),
 * - busyMs: how long the phone's processor was blocked by long tasks since
 *   the tap (Chrome only; 0 elsewhere).
 */
export interface NavigationTiming {
  dataMs: number | null;
  prefetched: boolean;
  busyMs: number;
}

// Long tasks (over 50ms) seen on this page, kept short: only recent ones
// matter for a page change.
const longTasks: { start: number; end: number }[] = [];
let watching = false;

/** Starts noting long tasks (once per page load; a no-op elsewhere). */
export function watchLongTasks(): void {
  if (watching || typeof PerformanceObserver === "undefined") return;
  watching = true;
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        longTasks.push({
          start: entry.startTime,
          end: entry.startTime + entry.duration,
        });
      }
      if (longTasks.length > 200) longTasks.splice(0, longTasks.length - 200);
    }).observe({ type: "longtask", buffered: true });
  } catch {
    // Not supported (Safari, Firefox): busyMs stays 0.
  }
}

/** Blocked time between `from` and `to` (performance.now() values). */
export function busyBetween(from: number, to: number): number {
  let busy = 0;
  for (const task of longTasks) {
    const start = Math.max(task.start, from);
    const end = Math.min(task.end, to);
    if (end > start) busy += end - start;
  }
  return Math.round(busy);
}

/** Reads the timing of a page change that started at `at` towards `path`. */
export function navigationTiming(at: number, path: string): NavigationTiming {
  const now = performance.now();
  let dataMs: number | null = null;
  let requested = false;
  try {
    for (const entry of performance.getEntriesByType(
      "resource",
    ) as PerformanceResourceTiming[]) {
      if (entry.startTime < at - 20) continue;
      const url = new URL(entry.name, window.location.href);
      if (url.pathname !== path || !url.searchParams.has("_rsc")) continue;
      requested = true;
      if (entry.responseEnd > 0) dataMs = Math.round(entry.responseEnd - at);
      break;
    }
  } catch {
    // No resource timing: leave it unknown.
  }
  return { dataMs, prefetched: !requested, busyMs: busyBetween(at, now) };
}
