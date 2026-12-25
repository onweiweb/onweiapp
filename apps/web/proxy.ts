import { fbcFromClickId, getSiteSetting } from "@onwei/core";
import { NextResponse, type NextRequest } from "next/server";
import { orderLinkRescue } from "./lib/orderLinkRescue";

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
  // Unsubscribe page and one-click link in admin Email sends (signed token).
  "/email/unsubscribe",
  "/api/email/unsubscribe",
  // Razorpay's server-to-server webhook (signature checked in the route) and
  // the scheduled clean-up of unpaid orders (CRON_SECRET checked).
  "/api/payments/razorpay/webhook",
  // Gupshup WhatsApp delivery updates and replies, MSG91 SMS delivery
  // reports and iThink courier updates (secret token checked in each route).
  "/api/webhooks/gupshup",
  "/api/webhooks/msg91",
  "/api/webhooks/ithink",
  "/api/cron/release-orders",
  "/api/cron/meta-resend",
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
  // Product list Meta's Commerce Manager reads (catalog ads).
  "/feeds/meta-catalog.csv",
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
// The last site mode this server read successfully. A short database outage
// then keeps the site in the same mode instead of sending every shopper (and
// a "payment done" call mid-checkout) to the waitlist page (2026-12-12).
let lastKnown: { siteMode: string; showBlogOnWaitlist: boolean } | null = null;

async function readSiteMode(): Promise<{
  siteMode: string;
  showBlogOnWaitlist: boolean;
} | null> {
  try {
    const setting = await getSiteSetting();
    lastKnown = {
      siteMode: setting.siteMode,
      showBlogOnWaitlist: setting.showBlogOnWaitlist,
    };
    return lastKnown;
  } catch (error) {
    console.error("[proxy] site mode read failed", error);
    return lastKnown;
  }
}

/** Test-only: forget the remembered site mode. */
export function _resetProxyForTests(): void {
  lastKnown = null;
}

// Meta's click cookies, saved by our server when a visitor lands from an ad
// (the link carries fbclid). Cookies written by the browser's own scripts
// last only 7 days on iPhones; these last 90, so a sale a week after the ad
// click is still credited to the ad. Only on ad landings: a Set-Cookie on
// every page would stop pages being served from the cache. Never when the
// visitor tapped Decline on the cookie bar.
const META_COOKIE_DAYS = 90;

function withMetaClickCookies(
  request: NextRequest,
  response: NextResponse,
): NextResponse {
  // Staff test link (admin, Meta tracking): this browser's events go to
  // Meta's Test events with the saved test code, not to the ads numbers.
  const testSwitch = request.nextUrl.searchParams.get("meta_test");
  if (testSwitch === "on")
    response.cookies.set("onwei_meta_test", "1", {
      path: "/",
      maxAge: 24 * 60 * 60,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
  else if (testSwitch === "off")
    response.cookies.set("onwei_meta_test", "", { path: "/", maxAge: 0 });
  const fbclid = request.nextUrl.searchParams.get("fbclid");
  if (!fbclid) return response;
  if (request.cookies.get("onwei_cookie_choice")?.value === "denied")
    return response;
  const options = {
    path: "/",
    maxAge: META_COOKIE_DAYS * 24 * 60 * 60,
    sameSite: "lax" as const,
    secure: request.nextUrl.protocol === "https:",
  };
  const current = request.cookies.get("_fbc")?.value;
  if (!current?.endsWith(`.${fbclid}`)) {
    const fbc = fbcFromClickId(fbclid);
    if (fbc) response.cookies.set("_fbc", fbc, options);
  }
  const fbp = request.cookies.get("_fbp")?.value;
  response.cookies.set(
    "_fbp",
    fbp ?? `fb.1.${Date.now()}.${Math.floor(Math.random() * 2147483647)}`,
    options,
  );
  return response;
}

export async function proxy(request: NextRequest) {
  return withMetaClickCookies(request, await gate(request));
}

async function gate(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // WhatsApp order buttons that got the whole order link pasted after
  // /account/orders/ (2026-12-25): send them to the order itself.
  const rescued = orderLinkRescue(pathname);
  if (rescued) {
    const target = new URL(rescued, request.url);
    target.search = request.nextUrl.search;
    return NextResponse.redirect(target);
  }

  // The waitlist page only makes sense in waitlist mode. Once the shop is
  // open, old /ontheway links (ads, emails, bookmarks) land on the homepage
  // with their UTM values (owner, 2026-12-10). Temporary redirect, so
  // switching back to waitlist mode brings the page back at once.
  if (pathname === "/ontheway" || pathname.startsWith("/ontheway/")) {
    const mode = (await readSiteMode())?.siteMode ?? "WAITLIST";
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

  const setting = await readSiteMode();
  if (!setting) {
    // Never read the mode on this server and the database is down. API calls
    // go through: each one checks what it needs itself, and redirecting a
    // payment confirmation to an HTML page loses the shopper's answer. Pages
    // fail closed to the waitlist page, as before.
    if (pathname.startsWith("/api/")) return NextResponse.next();
    const target = new URL("/ontheway", request.url);
    target.search = request.nextUrl.search;
    return NextResponse.redirect(target);
  }
  const { siteMode, showBlogOnWaitlist } = setting;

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

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
