# Feature reference

How each built feature works and where its code lives, grouped by area. Rules and gotchas are in `CLAUDE.md`; what
changed when is in `docs/RELEASE_NOTES.md`; open items are in `docs/OPEN_DECISIONS.md`; the commerce build plan with
its safety rules is `docs/COMMERCE_BUILD_PLAN.md`.

## Storefront pages

- From Figma: Homepage, Collection, PDP, About Us, Contact Us (`/contact`, admin Messages), Blogs (`/journal`),
  `/insiders` signup, warranty, legal pages. Audit log in `docs/FIGMA_AUDIT.md`.
- Caching: product, collection and home pages revalidate every 60s (lap prices and stock change without an admin
  save). Content pages with no prices (legal, About, Contact, Insiders, `/ontheway`, journal articles) refresh hourly
  and on every admin ping (`CONTENT_PAGES` in `apps/web/app/api/revalidate/route.ts`).
- Waitlist page order differs from Figma on purpose (owner): the signup form beside the "Join the movement" box, the
  animated cards (`WaitlistCards`) beside the photo.
- Product page: title line, price block with MRP and Insider price, feature chips, Add to cart plus Pre-order now /
  Buy now, warranty line, per-product pre-order line, score bars (`Product.ratings`), per-product FAQs (falls back to
  general), trust strip per category (Categories page), "Find your wei" from `Product.compareRows`, review photos and
  videos. Photos: square previews, arrows and keys, click-only zoom on computers; swipe, dots, arrows and preview row on
  phones; full-screen `PhotoViewer` (native `<dialog>`, `react-zoom-pan-pinch`).
- Offers & gifts row under the price (`ProductOffers`, `listProductOffers` in core `catalog/productOffers.ts`): the live
  lap's gift, the Insider gift and coupons with `Coupon.showOnProductPage`. Same rules as the bag; personal codes never
  show; Insiders-only items show locked (the page is prebuilt).
- Header search (`SearchLink`) opens a box under the header, Go goes to `/search` (products only). With no product
  matching every word, `/search` shows "Closest matches": spaces and hyphens ignored, small typos forgiven
  (`closeMatchScore`, core `catalog/closeMatch.ts`), scored over name, title line, category and tags.
- Product page on phones: the buy buttons pin to the bottom while the real ones are off screen, and hide over the
  footer (`ProductVariantPicker`).
- Bag drawer: only the pay buttons (`PayWays compact`) and a one-line "Delivering to" are pinned; items, "You'll also
  love", codes, totals, Insider box and the full address scroll above (`BagPay` with `BagScroll` / `BagFooter`).
- Shop all "Find your wei" quiz box is off unless `SiteSetting.showFindYourWei` (keep off until the quiz exists).
- Review sections hide when there are no reviews.
- "Onwei loves" pill (`Product.onweiLoves`, words in `SiteSetting.pickBadgeLabel`, drawn by `PickBadge`); shop order per
  category from admin Products > Order on the shop (`Product.shopPosition`, `SHOP_ORDER`).
- Homepage reviews number and the homepage / Shop all videos: Website content > Homepage sections > "Reviews number and
  videos" (`/api/content/homepage-settings`). Shop all plays a wide video on computers and a Short on phones.
- Interaction feedback is global CSS in `apps/web/app/globals.css` (`:where`, zero specificity): hand cursor, buttons tint
  on hover, links underline, buttons shrink when pressed (photo cards only dim: shrinking broke Android swipes). Classes
  `ui-btn`, `ui-icon`, `ui-icon-box` (44px tap boxes).
- Sideways rows: `DragScroll` (mouse drag), `ScrollArrows` (phones, inside `ScrollCarousel` or by `targetId`).
- Panels use one round chevron tab, `EdgeTab`; phone pop-ups close with `SheetHandle`.
- Loading: `NavigationLoader` shows a thin top bar and a `SquiggleLoader` pill from tap to arrival (120ms delay,
  `data-no-loader` opts out); after 6s it hides and loads the page fully. The page is never faded. `loading.tsx`
  placeholders (`LoadingBlocks`) for account, order, checkout and search. No extra background prefetching (`WarmPages`
  was removed 2026-12-16: it competed with the first load on phones).
- Phone speed: until a page's scripts arrive, a tap reloads the whole page, so the first download is kept small.
  PostHog loads after the page's `load` event (`track.ts` never imports `posthog-js` itself), `PhotoViewer` loads when
  opened, Summer Mood isn't preloaded, and `ScaledImage` sends `loading="eager"` photos at low priority (React otherwise
  preloads the first 10 eager images ahead of the scripts). Only the top photo of a page uses `priority`. Check with
  `npm run speed:phone -- <base> <path> [4g|slow]`; aim for under 3s on 4g.
- Shopper dates use ordinals ("10th-15th Dec", core `dates/ordinalDates.ts`, `@onwei/core/dates`); a pre-order ship date
  shown to shoppers is never in the past (`shopperShipDate`). Admin, emails and WhatsApp keep their own formats.
- Site photos: about 16 photos are replaceable in admin Website content > Site photos (`SITE_PHOTO_SLOTS`, core
  `content/sitePhotos.ts`; `SitePhoto` rows; pages read `cachedSitePhotos()`). Each keeps its file in `apps/web/public` as
  the fallback. Add a replaceable photo by adding a slot, never a second mechanism. Hand-drawn art stays fixed.
- Site text (Phase 1): admin Website content > Site text (`/content/text`) edits words, menus and footer links with
  draft, preview, publish and history. Spots in core `content/siteTextSlots.ts` (`SITE_TEXT_SLOTS`) and
  `siteLayoutSlots.ts`; storefront reads `getSiteContentForRequest()` / `getSiteText()` (`apps/web/lib/siteContent.ts`).
  Preview: a 10-minute signed link turns on Next draft mode (`/api/preview`, `PreviewBar`). Adding a spot: the page's
  words verbatim as `default`, one DOM text node per original run, then the zero-change check in `docs/TEST_PLAN.md`.
  Words with hand-drawn art on them are `locked`. Phases 2 to 4 stopped (Shopify move). Plan: `docs/SITE_TEXT_PLAN.md`.

## Pre-order offer box and pop-up

Client feedback 2026-12-22: the navy banner is gone. The product page shows a purple offer box under the price
(`PreorderOfferBox`) and the launch pop-up is the client's simpler design (`PreorderPopup`, Wei Box photo and drawings in
`public/images/preorder`). Both fill their words in from the laps (`offerCopy`: "Till 10th Jan", the % off, "exciting
gifts" when the lap has a gift, "This offer changes on 25th Dec." or, in the last lap, when pre-orders close), so nothing
needs editing when a lap changes. The pop-up shows once per visit, not over another pop-up, and not once something is
in the bag.

## Pricing, coupons and pre-orders

- One price per product: a variant's price is the MRP. Every discount (launch price, coupons, Insider %, pre-order laps)
  is set on Coupons and discounts and run by one engine (`priceCart`). Shop prices come from `loadShopPricing` /
  `withShopPrices` (core `catalog/productPage.ts`). Never add a second price or discount field on products.
- Percentage discounts round UP to whole rupees (`roundDiscountToRupee`).
- Gift items (mystery boxes) are products marked "Gift only": hidden from shoppers, on Inventory with a Gift label,
  reserved with each order that gets them.
- Pre-orders go through the bag and are paid in full. Laps (campaign tiers) can be "Insiders only"
  (`PreorderTier.insidersOnly`): in Insider week only Insiders check out and the lap % is their whole discount; later
  laps are open to all and Insiders add their usual %. One rule, `lapPricingFor` (core `preorders/campaign.ts`).
  Non-Insiders in Insider week see `InsidersOnlyPopup` at checkout. Pre-orders are sent to iThink by staff when stock is
  ready. Deposit columns, `RESERVED` and the `PREORDER_*` WhatsApp values stay until a post-launch clean-up
  (`RETIRED_PURPOSES`). Build plan sections 14a and 20.
- In pre-order mode, joining Insiders always needs approval (`getEffectiveJoinMode`). Invite rewards switch in admin.
- Catalog: 3 Pilates mats and 3 Pickleball paddles from the client's sheets (`import-product-sheets.ts`). Every variant
  needs an Inventory row (`ensureStockRows` makes 0-stock rows).

## Sign-in, checkout and account

- Sign-in: email gets the code by email; a phone or WEI code gets it by WhatsApp or SMS (shopper picks), a WEI code to
  that Insider's phone. Admin Settings > Sign-in codes switches each way (`SiteSetting.signIn*`, rule in core
  `otp/signInChannels.ts`, routes use `apps/web/app/api/_lib/phoneCodeDelivery.ts`): a failed WhatsApp code goes again by
  SMS. Limits: 60 per IP per 10 minutes, 3 per number. Sign-in requests give up after 25s.
- Forms show "By signing in, you agree..." lines (`ConsentNotice`), no required tick box; the optional WhatsApp offers box
  at checkout stays unticked (`ConsentCheckbox`) and saves a `ConsentLog` MARKETING row.
- Signed out, `/account` and order pages show the sign-in box in place (`SignInScreen`), never a redirect. After sign-in,
  `LoginClient` refreshes the page or `router.replace`s to `next`.
- Checkout is one page; pre-orders go straight to Razorpay. `CheckoutFlow` is keyed by account id. Email falls back to the
  last order's. Razorpay gets the email, name, phone and order number.
- My Account tabs are client tabs (`AccountTabs`, `history.replaceState`); the Insider card is drawn like the printed one.
- Customers cancel their own order before it ships (`cancelOrderByCustomer`, shares the staff cancel).
- Buttons sharing one busy state show the loader only on the one pressed (`sendingVia`, `pressed`).

- Paying from the bag and checkout (owner, 2026-12-16): one button per way to pay (`PayWays`, used by `BagPay` and
  checkout; no radio cards): online, part payment, cash on
  delivery, each only when it can be used for the bag. Signed in with a saved address and an order email
  (`GET /api/checkout/quick`, core `getQuickCheckout`), a button places the order and opens Razorpay from the bag
  ("Delivering to ... · Change"); otherwise it goes to `/checkout?pay=online|part|cod` with that way picked. Checkout
  and the bag share `placeAndPay` (same Meta and PostHog events: InitiateCheckout, AddPaymentInfo, then Purchase on the
  success page and from the server, `payment_method` online, cod or part_cod; `checkout_started` has `from: "bag"`).
- Unpaid part payment order (My Orders, payment failed and not finished pages): "Pay ₹199 now, rest on delivery" or
  "Pay ₹X in full" button (back to checkout with online picked; the unpaid order is replaced when the new one is placed).
- Sign-in (2026-12-18): the code check's reply carries the account and the bag (`sessionBodyFor`, `getCartView`), so
  the browser doesn't ask twice more; the box says "Signing you in..." with the top bar and a light cover that holds
  off taps until the page is ready ("Still signing you in, almost there" after 8s). PostHog `sign_in_finished`
  (`verify_ms`, `total_ms`, `one_trip`).
- The bag's Insider box sends the sign-in code as soon as Log in is tapped (`SignInPanel autoSend`), with "Send by SMS
  instead" on the code step. Account page: orders and details on the left, Insider card and invites in a column on the
  right (below on phones).

## Payments and money safety

- Razorpay Standard Checkout, server capture, webhook. `markOrderPaid` locks the order row and re-checks the payment; a
  late or second payment is flagged (`needsAttention`), never auto-refunded.
- `refundPayment` reserves the money (PENDING refund row, order locked) before calling Razorpay; failed refunds are put
  back and flagged. Anything needing a person goes through `flagOrder` / `alertStaff` (core `commerce/attention.ts`).
  Tests: `moneyFlows.audit.test.ts`.
- The clean-up cron (`/api/cron/release-orders`, every 15 min) asks Razorpay before cancelling an expired order; the
  webhook answers 503 when it can't check a payment so Razorpay retries.
- "Ask to pay again" (order page, `order:refund`): a Razorpay payment link (`requestRepayment`); webhook event
  `payment_link.paid` must be ticked in Razorpay.
- Cash options (owner, 2026-12-16), switched on in admin COD money > "Paying in cash", each for normal orders and
  pre-orders on its own: full cash on delivery (fee) and part payment (a flat advance online, the rest in cash at the
  door, its own fee). The COD min and max apply to both. Rules in core `commerce/paymentChoice.ts` (`PaymentChoice`
  RAZORPAY / COD / PART_COD, `cashChoiceProblem`, `paymentSplit`); the cart view returns `cash`, `payNow` and
  `payOnDelivery`. A part payment order is stored as `paymentMethod COD` with `Order.codAdvance` above 0: PENDING with a
  stock hold until the advance is paid through Razorpay (`markOrderPaid` expects the advance), then CONFIRMED and sent
  to iThink with `advance_amount` = what was paid online and `cod_amount` = the balance (iThink's request, 2026-12-16). Cash collected, COD money payouts and "Cash to collect"
  use total minus the advance. Cancel refunds the advance in full; a parcel coming back flags the order "refund the
  advance" (staff press Refund, not automatic, because a returning parcel is sometimes delivered after another try).
  Returns refund the advance through Razorpay first, the rest by UPI. "Prepaid only" coupons are refused for both cash
  options. WhatsApp value `cashDue` fills "cash to pay on delivery". Plan: `docs/PARTIAL_COD_PLAN.md`.

## Orders, delivery and invoices

- Admin Orders tabs: To ship, Pre-orders, In transit, Delivered, Returns & refunds, Cancelled, Unpaid checkouts, All.
  Rules in core `commerce/orderBoard.ts` (`orderViewWhere`, `REAL_ORDER_WHERE`); unpaid checkouts
  (`UNPAID_CHECKOUT_WHERE`) never show elsewhere. An unpaid checkout's order page has "Remind on WhatsApp".
- Customers tabs: Bought, Signed in not bought yet, All.
- iThink Logistics: cards and orders booked automatically, PIN check at checkout, shipped and delivered emails, tracking
  numbers pasted by staff when iThink returns none, webhook `POST /api/webhooks/ithink` (Bearer `ITHINK_WEBHOOK_TOKEN`).
  Build plan section 19. Also NDR (failed deliveries), return pickups, COD money page.
- iThink pays COD money on the first Friday after delivery + 7 days (account manager, 2026-12-16). The COD money import
  reads 14 days, so pressing "Update from iThink" once a week catches every payout.
- Every cancelled order emails the customer with the refund. Staff get a new-order alert as Onwei Orders.
- GST invoices: admin Invoices (`/invoices`). Core `packages/core/src/invoices/`: `buildInvoice` (pure GST maths, gaps
  listed in `warnings`), `issueInvoice` (yearly counter, frozen snapshot), `issueCreditNote`, `renderInvoicePdf` (drawn on
  request). Triggers: paid, delivered (PDF on the delivered email), staff, and `sweepInvoices` in the daily cron. Off
  until `InvoiceSetting.enabled` and a GSTIN. Build plan section 21.
- Warranty: `/warranty` shows the policy and a claim form; photos and videos upload straight to Blob
  (`/api/warranty/upload`, presigned via OIDC: the web project has `BLOB_STORE_ID`, not a read-write token). Claims are
  `WarrantyClaim` rows in admin Warranty claims.
- Review requests: daily cron `/api/cron/review-requests` (11:00 IST) emails orders delivered 5 to 30 days ago, once.
  Signed star links to `/review`; reviews save as Verified, unapproved (core `reviews/reviewRequest.ts`).
- Admin photo uploads shrink in the browser first (`apps/admin/app/_lib/imageUpload.ts`; Vercel refuses bodies over
  4.5MB).

## Messaging

- Email: Resend Pro (no daily cap; never bring back 100-a-day limits). Shoppers see one address, support@onwei.in;
  `EMAIL_REPLY_TO` is support@ on both projects; `INSIDER_EMAIL_REPLY_TO` stays Sakshi's address on purpose; admin@ is
  the staff login and order alert address only. Contact and warranty forms send an acknowledgement.
- Admin Email (`/email`): uploaded HTML to Insiders, customers and subscribers merged by address (core
  `email/contacts.ts`). Rules in `emailAllowed`: MARKETING only to Insiders and consented subscribers, never anyone
  unsubscribed (`EmailSuppression`); SERVICE to Insiders and buyers. HTML cleaned by `cleanCampaignHtml`; images to Blob
  `email/`; merge fields `{{first_name}}`, `{{full_name}}`, `{{insider_code}}`, `{{unsubscribe_url}}`; 50 per request via
  Resend batch; unsubscribe at `/email/unsubscribe` and one-click `/api/email/unsubscribe`.
- WhatsApp (Gupshup): admin Audience > WhatsApp (`/whatsapp`) with New message, Sent messages, Automatic messages, Every
  message. People list = Insiders and customers merged by phone (core `messaging/whatsapp/contacts.ts`). Rules in
  `sendAllowed`: marketing only to Insiders (not unsubscribed) and customers who ticked WhatsApp offers; utility to
  Insiders and buyers; STOP always out. API paths stay under `/api/insiders/whatsapp/*`.
- Automatic WhatsApp messages (`WHATSAPP_PURPOSES`, core `messaging/whatsapp/purposes.ts`), each off until a template is
  picked and switched on: sign-in code, Insider welcome and code, order updates (`sendOrderWhatsApp` beside each email),
  and "Finish your order" (`CHECKOUT_REMINDER`, Marketing, staff-sent from an unpaid checkout via
  `sendCheckoutReminder`, once a day per shopper, consent required). Template drafts: `docs/WHATSAPP_ORDER_TEMPLATES.md`.
- SMS: MSG91 (sign-in codes).

## Insiders

Waitlist signups and Insiders are the same people (admin says Insiders). Printed cards: 500 pre-made codes in
`InsiderCode`; "Make more cards" adds numbered batches (`fillInsiderCodePool`), each downloads on its own. The Insider
email is sent only from admin.

Joining opens as a pop-up over the page (`InsiderPopup`, client feedback 2026-12-22): any plain click on a link to
`/insiders` opens it instead (header, footer, "Be an Insider" by the Insider price, the Insider-week pop-up, the bag);
`/insiders` stays a page for shared links and new tabs. It asks `/api/insider/mode` which form to show. When joining is
invite-only, `InsiderAccessForm` shows the Insider-number box and the apply form together; a number that works turns
the form into the shorter join form, keeping what was typed.

## Legal and compliance

- Company name, CIN, registered address and Grievance Officer are admin Settings fields (`CompanyInfo` on Contact,
  `GrievanceOfficer` on Contact, Terms and Refunds; hidden until filled). `/refunds` is the footer's Return Policy link.
- Legal text lives in the DB per environment; changing `defaultLegalContent.ts` does not change prod. Edit in admin or
  run a script (below).

## Analytics (PostHog)

PostHog Cloud (US, project 649503), cookieless. Privacy notes in `docs/SECURITY_AND_DPDP.md`.

- Send side: `AnalyticsProvider` boots PostHog after first paint and sends pageviews by hand with `page_type`,
  `visit_id`, first-touch `ft_utm_*` / `ft_referrer_host`. Events go through the `/ingest` rewrite. Nothing loads without
  `NEXT_PUBLIC_POSTHOG_KEY`. Every event carries `in_app` (instagram, facebook, webview, none).
- Add an event: declare it in `apps/web/lib/analytics/events.ts`, then `track()` or `<TrackView>`. Forms use
  `useFormTracking(name, FIELDS)`. Speed events (slow cases only): `slow_navigation`, `slow_request`, `web_vital`;
  `page_ready` (ms until the page answers taps) is sent on every full page load. `slow_navigation` also says where
  the time went (2026-12-17): `data_ms` (tap to the page's data, null if not arrived), `prefetched`, `busy_ms` (processor
  blocked by long tasks, Chrome only). Page changes show only the thin top bar (the squiggle was removed 2026-12-17). `cookie_choice` (accepted or declined)
  when the cookie bar's buttons are tapped.
- Read side: core `analytics/` (`posthogClient`, `queries`, `attribution`, `utmBuilder`, `sourceLabels`,
  `salesReports`, `range`). Filter by `properties.environment`; use `properties.visit_id`, not `$session_id`.
- Admin Visitors (`/analytics`, `waitlist:view`): Visitors and Shop and journeys tabs; Today, Yesterday, Pick a day
  (`?day=`, India time, per-hour chart) or last 7/30/90 days. Visitors shows cookie bar choices per visit (accepted,
  declined, didn't choose); How people use the site shows "Page ready on phones" (median, slowest 10%, in-app). Reports cached 60s in production (`_data.ts`), none in
  dev; "Refresh numbers" limited to 6 a minute. Link builder at `/analytics/links` saves `TrackedLink` rows. With a page
  filter on, signup columns hide. UTM values are slugified on both sides before matching.
- Shop funnel "Paid" (`purchase_completed`, with `order_number` since 2026-12-21) comes from the thank-you page
  (`PurchaseBeacon`): only within an hour of payment (`isFreshPurchase`) and once per device, and `getShopFunnel` credits
  an order to the visit that first paid it. For sales counts trust Orders, not the funnel.
- Orders save the buying visit's source (`utmSource`, `referrerHost`, `landingPage`) for sales by source.
- Admin Orders shows each order's source (owner, 2026-12-18): a Source column (with the campaign), a Source filter
  (Instagram, Facebook, Google, WhatsApp, Direct or unknown, Other) and "Where they came from" on the order page
  (source, campaign, ad, sending site, first page). Rules in core `analytics/orderSource.ts` (`orderSourceLabel`,
  `orderSourceGroup`, `orderSourceWhere`; Meta's `ig`/`fb` tags and paid mediums read as "Instagram ad").
- PostHog speed: an uncached query takes about 5s; a cold page about 5 to 10s. `runHogql` times out at 20s.
- Env: web `NEXT_PUBLIC_POSTHOG_KEY`, `POSTHOG_INGEST_HOST`; admin `POSTHOG_PROJECT_ID`, `POSTHOG_HOST`,
  `POSTHOG_PERSONAL_API_KEY` (or `POSTHOG_ALLACCESS_TOKEN`). Local admin sets `POSTHOG_ENVIRONMENT=development`; never on
  Vercel. PostHog's "Cookieless server hash mode" must stay ON. Visitor location is empty (cookieless); signup location
  comes from Vercel IP headers.

## Meta ads (pixel, Conversions API, catalog)

Marketing guide (for the marketing team): https://claude.ai/artifact/TrVykRLqTW16mgxFAKLFZZ

- Every shop step goes to Meta twice, from the pixel and from our server, with one event id so Meta keeps one:
  PageView (browser only), ViewContent, Search, AddToCart (product page and cards), InitiateCheckout, AddPaymentInfo,
  Purchase, Lead (waitlist, Insiders, newsletter), CompleteRegistration (new account), Contact, plus server-only custom
  `OrderDelivered` and `OrderCancelled` (`system_generated`, only after a sale Meta heard about).
- Consent: on unless the visitor taps Decline (`CookieBanner.tsx`, `lib/analytics/consent.ts`); then nothing is sent
  from browser or server.
- Core: `metaShop.ts` (browser-safe `@onwei/core/meta-shop`, the numbers both copies send), `metaEvents.ts`
  (`sendMetaEvent`, the one server sender; `metaUserForCustomer`; `metaProductView`), `metaPurchase.ts`
  (`sendMetaOrderEvent`), `metaConversions.ts` (payload, hashing, Meta's cleaning rules), `metaLog.ts` (log, resends,
  settings, admin report).
- Web: forms send `metaEventId` with their own request (cart, quick add, place, contact, newsletter, verify-otp) and the
  route calls `sendMetaFromRequest` (`app/api/_lib/metaServer.ts`, after the response). Product view, start checkout and
  search post to `/api/meta/event` (three names only, rate limited, prices worked out on the server).
- The pixel loader is in `<head>` (`MetaPixelHead`); `MetaPixel` sends one PageView per new address. Meta's script loads at
  once (2026-12-17 it was delayed 3s for phone speed; landing page views against link clicks dropped in Ads Manager, so
  it was put back on 2026-12-18).
- Matching: `/api/auth/session` sets `onwei_mm` (hashed details, 30 days, cleared on sign-out and Decline), passed to
  `fbq("init")`. Ad landings (`fbclid`) get `_fbc`/`_fbp` for 90 days from `proxy.ts` (only on those responses: a
  Set-Cookie on every page would stop caching).
- Log: `MetaEventLog`, one row per event name + id (never sent twice). 5xx/429/unreachable sends are `RETRYING`, resent
  by the hourly cron `/api/cron/meta-resend` (gives up after 6.5 days); rows deleted after 30 days.
- Admin Audience > Meta ads tracking (`/meta-tracking`): counts, problems, match share, test code and domain code
  (`MetaSetting`, `settings:manage`), catalog link.
- Test mode: only browsers opened with `?meta_test=on` (cookie `onwei_meta_test`, one day) send with the saved test code;
  the flag rides on `MetaAdsContext.test`, so a test checkout's Purchase is a test event too.
- Domain verification: `MetaDomainTag` in the root layout `<head>`.
- Catalog feed: `/feeds/meta-catalog.csv` (`buildMetaCatalog`, core `catalog/metaCatalog.ts`), one row per product with
  the product id (same as event `content_ids`), MRP as price, today's price as sale price, "preorder" during a lap;
  products with no real photo are left out. Cached an hour.
- Env on both Vercel projects: `NEXT_PUBLIC_META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`; optional `META_TEST_EVENT_CODE`
  (applies to every server event, so leave it unset).

## Hosting and cost

- Each Vercel project skips its build when its app and packages didn't change (`ignoreCommand` turbo-ignore in each
  `vercel.json`, pinned to the installed turbo version). Speed Insights removed.
- Crons (web `vercel.json`): release-orders every 15 min, review-requests daily, meta-resend hourly.

## One-off scripts

All read `DIRECT_URL`, dry run unless `--apply`:

| Script                                             | Does                                                 |
| -------------------------------------------------- | ---------------------------------------------------- |
| `packages/core/scripts/import-product-sheets.ts`   | Loads the client's product sheets                    |
| `packages/core/scripts/reset-legal-page.ts <slug>` | Puts the standard legal text on a page               |
| `packages/core/scripts/update-privacy-meta.ts`     | Privacy, Cookies: what Meta receives (2026-12-16)    |
| `packages/core/scripts/set-shipping.ts`            | Shipper boxes and product weights                    |
| `packages/core/scripts/fix-live-copy.ts`           | Stale legal text, sheet typos, admin@ to support@    |
| `packages/core/scripts/copy-card-addresses.ts`     | Insider card addresses into existing accounts        |
| `packages/core/scripts/sign-in-speed.ts`           | Times WhatsApp and SMS sign-in codes (read only)     |
| `packages/database/scripts/apply-migrations.mjs`   | Backup for `prisma migrate deploy` on flaky networks |
