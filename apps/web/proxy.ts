import { SESSION_COOKIE_NAME } from "@onwei/auth";
import { getSiteSetting } from "@onwei/core";
import { NextResponse, type NextRequest } from "next/server";

// Reachable regardless of site mode, the waitlist page itself, the page it
// links to, the submit endpoint, and static assets.
const ALWAYS_ALLOWED_PREFIXES = [
  "/ontheway",
  "/about",
  "/privacy",
  "/terms",
  "/warranty",
  "/refunds",
  // The claim form on /warranty and its photo upload permission (rate
  // limited, uploads only to the warranty/ folder).
  "/api/warranty",
  "/api/waitlist",
  // Private links from the Insider email ("Share your address",
  // unsubscribe). Each request is checked against its signed token.
  "/insider",
  "/api/insider",
  // Newsletter unsubscribe page and one-click link (signed token checked).
  "/newsletter/unsubscribe",
  "/api/newsletter/unsubscribe",
  // Razorpay's server-to-server webhook (signature checked in the route) and
  // the scheduled clean-up of unpaid orders (CRON_SECRET checked).
  "/api/payments/razorpay/webhook",
  // Gupshup WhatsApp delivery updates and replies, MSG91 SMS delivery
  // reports and iThink courier updates (secret token checked in each route).
  "/api/webhooks/gupshup",
  "/api/webhooks/msg91",
  "/api/webhooks/ithink",
  "/api/cron/release-orders",
  // PIN lookup for address forms (city and state autofill), used by the
  // Insider "Share your address" form while the shop is hidden. Rate limited.
  "/api/checkout/pincode",
  // Analytics events (rewritten to PostHog in next.config.ts), must never
  // be redirected to the waitlist page.
  "/ingest",
  // Admin's server-to-server ping (triggerCatalogRevalidate), gated by its
  // own REVALIDATE_SECRET bearer-token check inside the route handler
  // itself, so allowing it past this site-mode gate doesn't weaken that.
  // Without this, every admin catalog edit's revalidate call silently 307s
  // instead of running, undetected because that call is fire-and-forget
  // and only checks for network errors, not response status, it was
  // masked by cachedCatalog.ts's 60s fallback window, not actually broken
  // in a user-visible way, but doing nothing.
  "/api/revalidate",
  "/images",
  "/favicon.ico",
  // app/robots.ts and app/sitemap.ts, without these, this same gate
  // 307s a crawler's request for robots.txt itself to /ontheway, which
  // defeats robots.ts's own WAITLIST-mode "disallow everything" response.
  "/robots.txt",
  "/sitemap.xml",
  // app/icon.png and app/apple-icon.png (favicon/apple-touch-icon file
  // conventions), favicon.ico is skipped by this proxy's own matcher
  // below, but these two aren't, so every browser tab/bookmark/home-screen
  // icon request was silently getting the waitlist page's HTML instead of
  // image bytes while gated. Exact matches, not prefixes, these are single
  // files, not directories, so the startsWith(`${prefix}/`) branch below
  // never applies to them.
  "/icon.png",
  "/apple-icon.png",
];

/**
 * Gates the whole storefront behind /ontheway while SiteSetting.siteMode is
 * WAITLIST, see docs/OPEN_DECISIONS.md. Next 16 Proxy runs on the Node.js
 * runtime by default, so a direct @onwei/core call is fine here; no need to
 * self-fetch an API route. getSiteSetting() already caches in-process for
 * ~15s (see packages/core/src/settings/siteSetting.ts), so this isn't a live
 * DB query on every request, though that cache is per server instance, not
 * shared across them, an admin toggling site mode is visible within one
 * cache window, not instantly everywhere.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The waitlist page only makes sense in waitlist mode. Once the shop is
  // open, old /ontheway links (ads, emails, bookmarks) land on the homepage
  // with their UTM values (owner, 2026-12-10). Temporary redirect, so
  // switching back to waitlist mode brings the page back at once.
  if (pathname === "/ontheway" || pathname.startsWith("/ontheway/")) {
    const mode = await getSiteSetting()
      .then((setting) => setting.siteMode)
      .catch(() => "WAITLIST");
    if (mode !== "WAITLIST") {
      const target = new URL("/", request.url);
      target.search = request.nextUrl.search;
      return NextResponse.redirect(target);
    }
    return NextResponse.next();
  }

  if (
    ALWAYS_ALLOWED_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return NextResponse.next();
  }

  let siteMode: string;
  let showBlogOnWaitlist = false;
  try {
    const setting = await getSiteSetting();
    siteMode = setting.siteMode;
    showBlogOnWaitlist = setting.showBlogOnWaitlist;
  } catch {
    // Fail closed to the pre-launch gate rather than 500ing or accidentally
    // exposing the unfinished storefront if the settings read fails.
    siteMode = "WAITLIST";
  }

  if (siteMode === "WAITLIST") {
    // The Blogs pages are open during the waitlist only when staff turned on
    // "Show blog posts on the waitlist page" in admin settings.
    if (
      showBlogOnWaitlist &&
      (pathname === "/journal" || pathname.startsWith("/journal/"))
    ) {
      return NextResponse.next();
    }
    // Keep the query string so a tagged link (utm_source=...) to any page
    // still lands on the waitlist with its UTM values.
    const target = new URL("/ontheway", request.url);
    target.search = request.nextUrl.search;
    return NextResponse.redirect(target);
  }

  // Signed out and heading to My Account or an order page: go straight to
  // sign-in from here. When the page itself redirected, the screen went blank
  // (only the company line showed) for a moment between the two pages. An
  // expired cookie still reaches the page, which redirects as before.
  if (
    (pathname === "/account" || pathname.startsWith("/account/")) &&
    !request.cookies.get(SESSION_COOKIE_NAME)?.value
  ) {
    const target = new URL("/login", request.url);
    target.search = "";
    target.searchParams.set("next", pathname);
    return NextResponse.redirect(target);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
