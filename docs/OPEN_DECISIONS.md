# Open decisions and open items

The one list of what is still open across Onwei: owner set-up, things waiting on outside services, decisions that need
an answer or a plan, design gaps and known loose ends. Audited 2026-11-26. When something closes, move it to "Decided"
(with the date) or delete it; don't leave stale entries. Build details live in `docs/COMMERCE_BUILD_PLAN.md`.

## Decided by default (override anytime, low cost to change)

| Decision                     | Default                                                                                                                         | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database                     | PostgreSQL + Prisma                                                                                                             | Orders, inventory, and coupons need real relational integrity (no overselling, no double-redemption)                                                                                                                                                                                                                                                                                                                                                                                                     |
| Monorepo tool                | Turborepo                                                                                                                       | Two apps, several shared packages, need one cached build/test pipeline                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Frontend styling             | Tailwind + headless components                                                                                                  | Fast to implement the Figma spec exactly without fighting a themed component library                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Hosting                      | Vercel Pro + Neon Postgres (via Vercel) + Vercel Blob (images/uploads)                                                          | Standard, low-ops pairing for a Next.js monorepo. Confirmed; Pro plan confirmed 2026-11.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Admin auth                   | Email + password (room for MFA later), separate from customer OTP auth                                                          | Different threat model than the storefront, see `docs/ARCHITECTURE.md`                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Amazon reviews               | Paid third-party reviews-aggregation service                                                                                    | Confirmed route; vendor not yet picked (see pending below).                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Figma access                 | Figma Dev Mode MCP server, connected live in Claude Code, rather than static exported files                                     | Confirmed; lets `apps/web` be built against the live file instead of manual exports. Needs the Figma file link + MCP server set up before Phase 1 UI work starts. Until it's connected, or for any screen/component genuinely missing from the file, `apps/web` UI work stops for explicit design approval instead of improvising, see root `CLAUDE.md` ground rule 8.                                                                                                                                   |
| Collection page reviews wall | Reuses the `HOME_WALL` `ReviewSurface` (same curated content as Homepage's wall) rather than a new `COLLECTION_WALL` enum value | Figma shows the same curated reviews repeated per page; a dedicated surface would need its own schema migration for a purely cosmetic difference. Revisit if Collection ever needs independently-curated reviews from Homepage's.                                                                                                                                                                                                                                                                        |
| SEO ownership                | Custom/in-house (own sitemaps, canonicals, structured data, redirects, meta) rather than a headless-CMS/SEO-plugin route        | Confirmed. `Redirect` (hard delete, no admin UI) and `Article` (hard delete, `isPublished` flag, same convention as `ValueProp`) plus `metaTitle`/`metaDescription` overrides on `Product`/`Category` shipped for this. `AggregateRating`/`Review` structured data deliberately withheld until a real customer-submitted review flow exists (today's `Review` rows are staff/seed-entered only), shipping it earlier risks a Google rich-result spam action against non-independently-submitted content. |
| hreflang / i18n routing      | Skipped, not building `[locale]` routing or hreflang alternates                                                                 | India-only, single locale, no second locale's content to point to today; would be pure YAGNI. Revisit only if international expansion becomes a real roadmap item, it changes routing architecture, not just a metadata addition.                                                                                                                                                                                                                                                                        |

## Decided (kept for history)

| Topic                     | Decision                                                                                                                                                                                                                            | When       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Consent on public forms   | No required tick box: a "By signing in, you agree to..." line above the button (sign-in, waitlist, Insiders, newsletter, reviews). Optional WhatsApp offers keep an unticked box. DPDP trade-off noted in docs/SECURITY_AND_DPDP.md | 2026-12-16 |
| Payment gateway           | Razorpay, live keys and webhook on prod                                                                                                                                                                                             | 2026-11-09 |
| Email                     | Resend, `onwei.in` and `mail.onwei.in` verified. `packages/emails` sends every email                                                                                                                                                | 2026-11-09 |
| SMS sign-in codes         | MSG91 (DLT), env vars set on the web project, real codes on prod (checked 2026-11-26)                                                                                                                                               | 2026-11-17 |
| WhatsApp                  | Gupshup. Sign-in template `onweisignincode` is Authentication and approved; templates managed in admin                                                                                                                              | 2026-11-16 |
| Delivery partner          | iThink Logistics: cards and orders live, webhook pushed (section 19 of the build plan)                                                                                                                                              | 2026-11-24 |
| Courier status updates    | iThink webhook with Bearer token, re-checked with Track Order; buttons stay as backup                                                                                                                                               | 2026-11-26 |
| Vercel plan               | Pro                                                                                                                                                                                                                                 | 2026-11    |
| Pre-orders                | Through the bag with a reserve (build plan section 14a)                                                                                                                                                                             | 2026-11-26 |
| Insiders access           | Invite-only switch built (admin join mode); prod still open signup until the owner flips it                                                                                                                                         | 2026-11-26 |
| Refund email              | One email per staff refund (return, cancelled order or pre-order, order page refund)                                                                                                                                                | 2026-11-28 |
| Failed deliveries (NDR)   | Order flagged with the courier's reason; staff choose Try again or Send it back                                                                                                                                                     | 2026-11-28 |
| Return pickups            | Staff Book pickup on an approved return (iThink reverse parcel), webhook follows it                                                                                                                                                 | 2026-11-28 |
| COD money                 | Admin COD money page reads iThink payouts, marks orders paid out, flags wrong amounts                                                                                                                                               | 2026-11-28 |
| Newsletter                | Written and sent from admin in daily batches, opt-in only by default, one-click unsubscribe                                                                                                                                         | 2026-11-28 |
| PIN autofill              | Empty city and state filled from iThink's PIN data in every address form                                                                                                                                                            | 2026-11-28 |
| Meta pixel                | PageView on every page, Lead on each new signup from browser and server, counted once                                                                                                                                               | 2026-11-30 |
| Meta pixel consent        | On unless the visitor taps Decline (opt-in hid about 88% of ad visits from Meta); revisit for DPDP                                                                                                                                  | 2026-12-04 |
| Resend plan               | Pro (50,000 emails a month, no daily cap); admin email senders default to everyone waiting                                                                                                                                          | 2026-12-11 |
| Static sign-in code       | `OTP_STATIC_CODE` removed from the prod web project; phone sign-in uses MSG91 and Gupshup only                                                                                                                                      | 2026-12-11 |
| Shopper contact address   | support@onwei.in everywhere shoppers see one, and as the reply-to on shop emails (owner)                                                                                                                                            | 2026-12-11 |
| Live copy fix             | Stale Terms/Privacy/Refunds text and sheet typos fixed on prod (`fix-live-copy.ts`)                                                                                                                                                 | 2026-12-11 |
| WhatsApp section          | Own menu item; sends to Insiders and customers; marketing only with consent (checkout box)                                                                                                                                          | 2026-12-11 |
| Sign-in code switches     | Admin Settings > Sign-in codes turns email, SMS, WhatsApp on or off; failed WhatsApp codes go by SMS                                                                                                                                | 2026-12-12 |
| Shop order and pill       | Products > Order on the shop sets the order and the "Onwei loves" pill (words editable)                                                                                                                                             | 2026-12-12 |
| Ordinal dates             | Shoppers see "10th-15th Dec" (ribbon, laps, pop-up, delivery lines); admin, emails, WhatsApp unchanged                                                                                                                              | 2026-12-12 |
| Ship date after it passes | Pre-orders placed after the campaign's ship date show today + 2 working days (`shopperShipDate`); staff keep the campaign date                                                                                                      | 2026-12-12 |
| Sign-in IP limit          | 60 code requests per IP per 10 minutes (was 10; shared mobile IPs), 3 per number unchanged                                                                                                                                          | 2026-12-12 |
| Site mode during outage   | The storefront gate keeps the last mode it read; API calls are never sent to the waitlist page                                                                                                                                      | 2026-12-12 |
| Offers & gifts row        | Product pages list the lap gift, Insider gift (locked) and coupons ticked "Show on product pages"                                                                                                                                   | 2026-12-14 |

## Owner set-up in admin (no code needed)

- **Admin Email (built 2026-12-14, not pushed):** before the push, the owner runs the prod migration
  `20261223100000_email_campaigns` (`DIRECT_URL="<prod>" npx prisma migrate deploy` from `packages/database`). After
  it is live: send one test to yourself from Email > New email, open it in Gmail on a phone and a computer, then send a
  small real email. Defaults taken without a decision (change any time): customers who only bought get "About their
  order or membership" emails but not offers (no email-offers tick exists; checkout's tick is WhatsApp only); opens and
  clicks are not tracked (Resend webhooks, later if wanted); no drafts saved on the server (the upload in progress is
  kept in that browser).

- **Site text (live 2026-12-14, 8f2bb5e; parked by the owner the same day):** when picked up again, publish one small change in admin Site text, check it with Preview and on
  the live site, then put it back (History). Staff guide: `docs/SITE_TEXT_GUIDE.md`. Phases 2 to 4 are stopped
  (moving to Shopify after pre-orders).
- **Search Console (in progress 2026-12-14):** Domain property `onwei.in` verified. Request a recrawl of robots.txt
  once the report fills in, resubmit the sitemap (it now lists blog posts), and request indexing for the homepage,
  collections, products, `/about` and both blog posts.
- **Handover checklist (raised 2026-12-14, nothing decided yet):** move billing and owner roles for Vercel, Neon,
  Upstash, PostHog, Resend, Razorpay, MSG91, Gupshup, iThink, Meta and the domain registrar to the client (developer
  stays a member), with 2FA everywhere; rotate secrets the developer has handled (`VERCEL_TOKEN`, session secrets,
  webhook tokens); give the client an owner staff account and remove or downgrade developer and test accounts; tell the
  client about the 11 Jan 2027 lap end (checkout shuts until LIVE); agree a support arrangement.

- **Launch:** prod is in PREORDERS mode since 2026-12-10. Next is LIVE (admin Settings, site mode) when the normal shop
  opens. Check Homepage, a collection page and a product page right after: those pages are prebuilt. **The last lap ends
  11 Jan 2027 00:00 IST:** after that the bag and checkout stay shut (PREORDER_CLOSED) until someone flips to LIVE.
- **Costs (audit 2026-12-14):** Vercel billed only the $20 plan in the last 30 days (usage about $15, inside the
  included $20 credit). Still to do by the owner: Vercel spend alerts (about $40) and a hard cap (about $100) in Team
  Settings > Billing > Spend Management (the API can't read it); in Neon, check plan, max compute size (0.25 to 1) and
  monthly compute hours, and let the dev database sleep when idle; set PostHog's billing limit to $0; drop Resend to the
  free plan if no newsletter or Insider blasts are planned.
- **Lap names:** the public laps are named "Tier 1/2/3" on prod and every page's ribbon shows them. Rename them in
  Coupons and discounts > Pre-order (audit 2026-12-12).
- **Pre-order stock:** pre-orders hold real Inventory stock; a product at 0 shows out of stock mid-campaign, and unpaid
  checkouts hold stock for 15 minutes. Keep prod Inventory at what you're willing to pre-sell.
- **Google Search Console (in progress, 2026-12-14):** Google still shows "No information is available" for onwei.in
  because it last crawled while the WAITLIST robots.txt blocked everything. Owner is adding a Domain property for
  `onwei.in` (DNS TXT record; nameservers are Google Cloud, likely Squarespace Domains; keep the existing SPF TXT). Then
  submit `https://www.onwei.in/sitemap.xml` and request indexing for `/`, `/collection/pickleball`, `/collection/pilates`.
- **Copy fixes in admin (audit 2026-12-12):** a long dash in the value card "You show up (long dash) between work, life..."
  (homepage, collections, every product page); product names read "OnWei" (brand is "Onwei"); Sweat-heart compare row
  "its rubber and weight keeps it flat" (keep); footer Spotify link carries share junk (`utm_source=whatsapp&dlsi=...`).
- **Shop all "Find your wei" box:** off (owner, 2026-12-10). Switch it on under Website content, Homepage sections,
  "Reviews number and videos" once the quiz exists (the Start quiz button links nowhere yet).
- **Design approval:** built at the owner's request with no Figma frame (2026-12-10), get the designer's OK: the header
  search box, the Insider card on My Account, the product photo viewer (click zoom, arrows and preview rows, magnifier
  badge), the "Onwei loves" pill, the product page Offers & gifts row, the pre-order ribbon's lap dates row on phones, the squiggle
  page loader and loading placeholders, and the Site photos admin "keep in view" crops.
- **Site photos, first real upload:** replace one photo in admin Website content > Site photos on prod and check it on
  the site (uploads can't run locally). Back to original undoes it.
- **Printed cards, next run:** the client wants 200 more cards: Insiders > Printed cards > Make more cards (200), then
  "Download this batch" for the printer and ask for a proof first.
- **Pre-order laps (owner, 2026-12-10, code live, prod migrated):** in Coupons and discounts > Pre-order, set Lap 1
  "Insider week" (tick "Insiders only", 20%, days as wanted), then the public laps with their own % and days. Switch
  off the "launch price" automatic offer (owner is doing it), or it stacks on every lap.
- **Pre-orders:** send each paid pre-order to iThink from its order page when the stock is ready.
- **Insiders:** invite reward rules, flip the join mode to invite-only, Insider tiers (none set), send the Insider email.
- **Shop:** GST rate and HSN per product (Invoices > HSN and GST per product), and the invoice settings (GSTIN); shop rules (free delivery threshold, delivery fee, return window); cash on delivery
  on or off, its fee and limits are on the COD money page (client wants it off for now, 2026-12-09); give a role the refund permission.
- **Content:** movers number, and the video links (Website content, Homepage sections, "Reviews number and videos": homepage
  and Shop all, wide and Short). The video posters are still the old stock photos.
- **WhatsApp order updates:** the seven order messages are built and off. Submit the drafts in
  `docs/WHATSAPP_ORDER_TEMPLATES.md` to Gupshup as Utility, then pick and switch each on in admin WhatsApp templates.
- **WhatsApp:** in admin WhatsApp, check every message that is On points at an approved template. Rejected for
  "Incorrect Category" (as of 2026-11-26): `onwei_insider_code`, `onwei_insidersv2`, `insider_nudge_2`,
  `insider_nudge_4`, `insider_message_5`, `insider_message_113`.

- **Real catalog (done on prod, checked on the live site 2026-12-11):** only the three Pilates mats and three
  Pickleball paddles are listed, all with real photos and in stock. Price = the sheet's MRP; discounts come from Coupons
  and discounts and the pre-order laps.
- **Shipping (done on prod 2026-12-10):** Pilates box 66 x 15.2 x 15.2 cm, Pickleball box 63.5 x 43.2 x 10.2 cm, empty
  box 300 g each, product weights from the sheets (`packages/core/scripts/set-shipping.ts`).
- **Warranty (live 2026-12-10):** claim form and admin Warranty claims are live; Blob is connected to the web project
  (OIDC, `BLOB_STORE_ID`). If not done yet, run `scripts/reset-legal-page.ts warranty --apply` (packages/core) to put the
  new policy text on prod. The policy says "paddle" in two places although mats are sold too; edit in admin if wanted.
- **Still open from the client's sheets:** the mats' Construction and Thickness rows have [placeholders] (for example
  Sweat-heart "PU [heat-bonded?] to rubber"); Pose-itive's FAQ describes a ribbed top and pod base that don't match its
  specs. Typos are handled by the live copy fix above.
- **Legal details (live, checked 2026-12-11):** company name, CIN, registered address and Grievance Officer show on
  the site. Annual Return on the site is due only after 31 December 2027. Not built: GSTIN display (add if the client
  wants it).
- **Clean-up migration after launch:** drop `SiteSetting.trustHeading` / `trustPoints` (unused since 2026-12-10).

## Live since the 2026-11-28 round, first real checks still to do

- Book one return pickup (iThink's docs disagree on which couriers do reverse pickups), press "Update from iThink" on
  COD money (if COD is on), send the first newsletter as a test to staff.
- Optional on the admin Vercel project: `EMAIL_FROM` (and `NEWSLETTER_EMAIL_FROM`). Without them, emails sent from admin
  (shipped, refunds, newsletter) go from `Onwei <hello@onwei.in>` (replies already go to support@onwei.in).

## Waiting on outside services

- **iThink:** reply sent or to send: yes to enabling live Order Details, and connect the webhook (URL
  `https://www.onwei.in/api/webhooks/ithink`, Bearer Token = `ITHINK_WEBHOOK_TOKEN`). Then watch the next pickup update
  by itself and check the Vercel runtime logs.
- **MSG91 / Gupshup:** confirm the first live SMS code and WhatsApp sign-in code on prod (admin Text messages and
  WhatsApp logs). WhatsApp hit Meta's spam limit (#471) on 2026-12-12: failed codes now go by SMS automatically; switch
  WhatsApp off in Settings > Sign-in codes if it keeps failing, and check the number's quality rating in Gupshup/Meta. Confirm the Gupshup parameter order for Copy code and URL buttons on the first live Insider send.

## Needs a decision or a plan (don't build without one)

- **Move to Shopify after pre-orders (owner told the client, 2026-12-14):** once the pre-order campaign is done, normal
  orders go live on Shopify; this site runs the campaign until then. Build plan with a checklist per module:
  `docs/SHOPIFY_BUILD_PLAN.md` (questions for the owner at its end). Site text Phases 2 to 4 are stopped. Keep the
  current admin read-only after the switch until returns on old orders close.

- **Pages refresh every 30s, not hourly (found 2026-12-14):** the header's pre-order status cache (30s) sets the
  refresh time of every page, so the cost round's hourly content pages are not in effect (details in
  `docs/SCALABILITY_AND_HOSTING_NOTES.md`). Options: let the ribbon load its status after the page (it was moved into
  the page to stop it popping in), or accept 30s. Shopper experience first.
- **Error monitoring:** nothing alerts on server errors, failed crons or webhooks today (no Sentry or log drain).
  Raised for the handover; needs a yes (new dependency).

- **Meta follow-ups (2026-12-16 round):** every shop step goes from browser and server (see CLAUDE.md). Still to do:
  (1) add `NEXT_PUBLIC_META_PIXEL_ID` and `META_CAPI_ACCESS_TOKEN` to the admin Vercel project (same values as web) so
  delivered and cancelled events from admin go out; (2) marketing team: turn on Automatic Advanced Matching (all
  fields), do NOT click "Connect now" on "Conversions API with Meta" (that is Meta's hosted gateway; we send directly,
  and it would double the work), add UTM tags to every ad; (3) privacy page line about sending hashed contact details
  to Meta (draft in the release notes, owner edits it in admin); (4) stages 3 and 4 built 2026-12-16 (Meta ads tracking page, log and resends, domain tag, catalog feed); after
  the push the marketing team adds the catalog feed in Commerce Manager and the domain code in admin. (5) WhatsApp "Finish
  your order": submit the drafted template (Marketing) in Gupshup, then switch it on in admin. Google Ads purchase tracking needs the owner's conversion ID.
- **Phone page stalls:** shoppers saw 30 to 50s page changes on phones (2026-12-11), cause unknown. A 6s full-reload
  fallback is live; read `slow_navigation`, `slow_request` and `web_vital` in PostHog to find the cause.
- **GST invoicing:** built 2026-12-14 (admin Invoices), off until the owner sets it up. To go live: add the GSTIN (its
  first two digits set the business state), fill HSN codes and GST rates (Invoices > HSN and GST per product; rates
  given: yoga mats 18%, pickleball 5%), check Preview, then tick "Make invoices for orders". Defaults the CA should
  confirm: delivery and COD fees taxed at the main item's rate and HSN; free gifts listed at 0; numbers PREFIX/YYYY/NNNNN
  restarting each April; credit notes spread the refund over the invoice's lines by value; orders before the start date
  are not invoiced automatically. Not built: business GSTIN at checkout (B2B invoices), e-invoicing (IRN, only needed
  above Rs. 5 crore turnover).
- **CRM:** not started on purpose. HubSpot and DevRev startup perks are on the table.
- **iThink extras:** showing the expected delivery date (`edd_date`), a scheduled COD money import.
- **Amazon reviews vendor:** route decided (paid aggregation service, Amazon's API has no review text), vendor and
  pricing not picked.
- **Newsletter extras:** segments, scheduling, open and click tracking, bounce and complaint webhooks.
- **Smaller:** a separate sender for order emails (`orders@mail.onwei.in`), the pre-order marquee,
  relabelling the "Total" line on the reserve checkout.
- **Privacy and data:** application-level encryption of `Customer.phone` / `email`; Neon backup and point-in-time
  restore retention; client sign-off on PostHog's US region and whether to show a consent banner (a banner is new
  storefront UI, needs design approval).
- **Analytics cost at scale:** send PostHog events straight to PostHog instead of through `/ingest` if the Vercel bill
  grows (every event is a Vercel request today).

## Storefront design gaps (need an approved layout first, ground rule 8)

- **Launch pop-up figure:** the owner's reference shows a figure doing the splits on a mat; the pop-up uses the existing
  player drawing until that illustration is sent (PNG, SVG or Figma node).
- **Lap names:** the reference writes "Insider week" (small w); see Owner set-up for the "Tier" names.

- **Login, journal article and 404** have no Figma frame.
- **Mobile Homepage** hides the "Designed to Move." heading, "at your pace" note and marquee because the mobile frame
  has none of them. Confirm that is intended.
- **PDP review photos** (two per review in Figma) need a review image model, which is a schema change and a plan.
- **PDP value cards** use different copy in Figma than the Homepage cards, but both read one `ValueProp` table.
- **PDP marquee** shows review quotes (Figma 759:3116), so the admin's old "PDP" marquee surface shows nowhere. Remove
  it from the admin or give it a new home.
- **Mobile marquee between About and Reviews** (761:5063) has its own items in Figma, today it reuses the Showcase items.
- **Footer consent checkbox** is not in Figma, needs design sign-off (it is required by the consent rule).
- Not yet audited against Figma: mobile PDP below the info panel, tablet widths by eye. See `docs/FIGMA_AUDIT.md`.

## Tech loose ends

- Tests: the two failing tests are fixed, DB tests default to a 60s timeout and DB test files run one at a time
  in every package (2026-11-28). Run the full DB suite once to confirm nothing else is flaky.
- After launch (site mode LIVE): one clean-up migration drops the unused pre-order deposit columns (`Order.reserveTotal`,
  `balanceDue`, `balance*`, `creditCouponId`; campaign `reserve*`, `nudgeDaysBeforeClose`, `balanceDueDaysAfterClose`,
  `reserveAmount`; `StoreSetting.refundKeepsGatewayFee`), `OrderStatus.RESERVED` and the `PREORDER_*` WhatsApp purposes
  (then remove `RETIRED_PURPOSES`). Check prod has no RESERVED orders first.
- Dashboard counts may move to summary tables (schema change); `InventoryLog.productVariantId` can be made required in a
  later migration.
- From the 2026-12-12 audit, offered and not approved yet: the homepage `<title>` is just "Home" (the "| Onwei" template
  isn't applied) and no page has og:/twitter preview tags; checkout says "3 to 5 working days" (hardcoded in
  `deliveryLine` and `ResultParts`) while Refunds says 2 days to dispatch plus 3 to 7; the product page's second button
  shows "buy now" until `/api/preorder/status` loads, then "pre-order now" (pass the server's status in as `initial`);
  a Content-Security-Policy header (do carefully: Razorpay, PostHog, Meta, YouTube).
