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

| Topic                   | Decision                                                                                               | When       |
| ----------------------- | ------------------------------------------------------------------------------------------------------ | ---------- |
| Payment gateway         | Razorpay, live keys and webhook on prod                                                                | 2026-11-09 |
| Email                   | Resend, `onwei.in` and `mail.onwei.in` verified. `packages/emails` sends every email                   | 2026-11-09 |
| SMS sign-in codes       | MSG91 (DLT), env vars set on the web project, real codes on prod (checked 2026-11-26)                  | 2026-11-17 |
| WhatsApp                | Gupshup. Sign-in template `onweisignincode` is Authentication and approved; templates managed in admin | 2026-11-16 |
| Delivery partner        | iThink Logistics: cards and orders live, webhook pushed (section 19 of the build plan)                 | 2026-11-24 |
| Courier status updates  | iThink webhook with Bearer token, re-checked with Track Order; buttons stay as backup                  | 2026-11-26 |
| Vercel plan             | Pro                                                                                                    | 2026-11    |
| Pre-orders              | Through the bag with a reserve (build plan section 14a)                                                | 2026-11-26 |
| Insiders access         | Invite-only switch built (admin join mode); prod still open signup until the owner flips it            | 2026-11-26 |
| Refund email            | One email per staff refund (return, cancelled order or pre-order, order page refund)                   | 2026-11-28 |
| Failed deliveries (NDR) | Order flagged with the courier's reason; staff choose Try again or Send it back                        | 2026-11-28 |
| Return pickups          | Staff Book pickup on an approved return (iThink reverse parcel), webhook follows it                    | 2026-11-28 |
| COD money               | Admin COD money page reads iThink payouts, marks orders paid out, flags wrong amounts                  | 2026-11-28 |
| Newsletter              | Written and sent from admin in daily batches, opt-in only by default, one-click unsubscribe            | 2026-11-28 |
| PIN autofill            | Empty city and state filled from iThink's PIN data in every address form                               | 2026-11-28 |
| Meta pixel              | PageView on every page, Lead on each new signup from browser and server, counted once                  | 2026-11-30 |
| Meta pixel consent      | On unless the visitor taps Decline (opt-in hid about 88% of ad visits from Meta); revisit for DPDP     | 2026-12-04 |

## Owner set-up in admin (no code needed)

- **Launch:** prod is in PREORDERS mode since 2026-12-10. Next is LIVE (admin Settings, site mode) when the normal shop
  opens. Check Homepage, a collection page and a product page right after: those pages are prebuilt.
- **Shop all "Find your wei" box:** off (owner, 2026-12-10). Switch it on under Website content, Homepage sections,
  "Reviews number and videos" once the quiz exists (the Start quiz button links nowhere yet).
- **Design approval:** the header search box and the Insider card on My Account (2026-12-10) have no Figma frame; built
  at the owner's request, get the designer's OK.
- **Pre-order laps (owner, 2026-12-10, code live, prod migrated):** in Coupons and discounts > Pre-order, set Lap 1
  "Insider week" (tick "Insiders only", 20%, days as wanted), then the public laps with their own % and days. Switch
  off the "launch price" automatic offer (owner is doing it), or it stacks on every lap. The prod Terms "Pre-orders"
  text still says Insiders only: update it in admin (new default in `defaultLegalContent.ts`).
- **Pre-orders (paid in full, from 2026-12-09):** create the campaign and gift-only products, enter stock
  in Inventory (pre-orders sell only what's in stock), replace the "Pre-orders" section of the Terms on prod (Legal
  pages; prod text still describes the reserve, the new default is in `defaultLegalContent.ts`) and drop the reserve
  sentence from "Returns and refunds", then set site mode to PREORDERS. Send each paid pre-order to iThink from its
  order page when the stock is ready.
- **Insiders:** invite reward rules, flip the join mode to invite-only, Insider tiers (none set), send the Insider email
  (Resend free plan: 100 a day).
- **Shop:** GST rate and HSN per product; shop rules (free delivery threshold, delivery fee, return window); cash on delivery
  on or off, its fee and limits are on the COD money page (client wants it off for now, 2026-12-09); marquee text (still says ₹1500); give a role the refund permission.
- **Content:** remove the placeholder photo rows on prod products (then delete the old `placeholder-*.png` files from
  the repo); movers number, and the video links (Website content, Homepage sections, "Reviews number and videos": homepage
  and Shop all, wide and Short). The video posters are still the old stock photos.
- **WhatsApp:** in admin WhatsApp, check every message that is On points at an approved template. Rejected for
  "Incorrect Category" (as of 2026-11-26): `onwei_insider_code`, `onwei_insidersv2`, `insider_nudge_2`,
  `insider_nudge_4`, `insider_message_5`, `insider_message_113`.

- **Real catalog (owner, 2026-12-10, done on prod):** the three Pilates mats and three Pickleball paddles from the
  client's sheets are the only products (`packages/core/scripts/import-product-sheets.ts`, dry run unless `--apply`).
  When photos, stock and the campaign are ready, run it once more with `--live --remove-others --apply` to make them live
  and soft delete every other non-gift product (or do both in admin). Price = the sheet's MRP; discounts come from
  Coupons and discounts and the pre-order laps. Each sport's trust strip comes from its sheet.
- **Shipping (done on prod 2026-12-10):** Pilates box 66 x 15.2 x 15.2 cm, Pickleball box 63.5 x 43.2 x 10.2 cm, empty
  box 300 g each, product weights from the sheets (`packages/core/scripts/set-shipping.ts`).
- **Warranty (live 2026-12-10):** claim form and admin Warranty claims are live; Blob is connected to the web project
  (OIDC, `BLOB_STORE_ID`). If not done yet, run `scripts/reset-legal-page.ts warranty --apply` (packages/core) to put the
  new policy text on prod. The policy says "paddle" in two places although mats are sold too; edit in admin if wanted.
- **Still open from the client's sheets:** the mats' Construction and Thickness rows have [placeholders]; typos
  (cushioining, betterr, rubberr, Doesnt); Pose-itive's FAQ describes a ribbed top and pod base that don't match its
  specs; product photos.
- **Legal details (2026-12-10):** prod migration `20261212100000_legal_details` before the push (SiteSetting is read on
  every request). Then in admin: Settings > "Company and grievance details" (company name, CIN, registered address,
  Grievance Officer name, designation, email, phone) and the support phone and email; each product's Country of origin;
  Legal pages > "Shipping, cancellation and refunds" (fill the [bracketed] numbers). Annual Return on the site is due
  only after 31 December 2027. Not built: GSTIN display (add if the client wants it).
- **Clean-up migration after launch:** drop `SiteSetting.trustHeading` / `trustPoints` (unused since 2026-12-10).

## Built 2026-11-28, waiting to go live

- **Prod migrations, before the push** (owner, `DIRECT_URL="<prod>" npx prisma migrate deploy` from `packages/database`):
  `20261128120000_ndr_failed_delivery`, `20261128130000_return_pickups`, `20261128140000_cod_remittances`,
  `20261128150000_newsletter_issues`. All additive.
- **Vercel (admin):** optional `NEWSLETTER_EMAIL_FROM` (e.g. `Onwei <news@mail.onwei.in>`, falls back to `EMAIL_FROM`).
  `INSIDER_LINK_SECRET` must be set on admin and web: it signs newsletter unsubscribe links too.
- **First real checks on prod:** book one return pickup (iThink's docs disagree on which couriers do reverse pickups),
  press "Update from iThink" on COD money, send the first newsletter as a test to staff, upload one large product photo.
- **iThink webhook:** no pushes seen in a 30-minute watch of the live logs (2026-11-27). Check the runtime logs after
  the next real pickup or delivery.

## Waiting on outside services

- **iThink:** reply sent or to send: yes to enabling live Order Details, and connect the webhook (URL
  `https://www.onwei.in/api/webhooks/ithink`, Bearer Token = `ITHINK_WEBHOOK_TOKEN`). Then watch the next pickup update
  by itself and check the Vercel runtime logs.
- **MSG91 / Gupshup:** confirm the first live SMS code and WhatsApp sign-in code on prod (admin Text messages and
  WhatsApp logs). Confirm the Gupshup parameter order for Copy code and URL buttons on the first live Insider send.

## Needs a decision or a plan (don't build without one)

- **Meta pixel follow-ups:** shop events (ViewContent, AddToCart, InitiateCheckout, Purchase) once prod is LIVE. The
  pixel is on unless the visitor declines (2026-12-04); prod's privacy text needs the matching update. Also verify a
  test Lead in Events Manager (Browser and Server, deduplicated) after a signup.
- **GST invoicing:** parked (owner, 2026-12-10). Rates given: yoga mats 18%, pickleball 5%. Wanted: an invoice emailed
  when an order is delivered and downloadable from the order page. A plan was drafted (Invoice table with a frozen copy
  and yearly number series, CGST+SGST or IGST by state, PDF on request, credit notes on refunds) but not approved. Open:
  GSTIN and its state, HSN codes, GST on the delivery fee, free gift lines, number format, business GSTIN at checkout,
  invoicing orders placed before launch. No schema until approved.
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
