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
