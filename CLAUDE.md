# CLAUDE.md

Read this before touching anything in this repo. If a one-off instruction in
chat conflicts with something here, ask, don't silently pick one.

## What this project is

A sports-clothing storefront (customer-facing) plus an internal CMS/admin app,
built as a Next.js monorepo. Two very different audiences share one codebase:
shoppers, who get the exact Figma-specced UI, and internal ops staff, who get a
plain, functional CMS UI with no set design system.

## Ground rules

1. **Plan Mode for anything non-trivial.** Before adding a feature, changing the
   database schema, adding a dependency, or touching auth, payments, or
   discounts, switch to Plan Mode (`Shift+Tab`, or this project's default,
   see `.claude/settings.json`), write a short plan (what changes, which files,
   any migration, any new env var), and wait for explicit approval. Typo fixes
   and work that's already inside an approved plan don't need a new round.
2. **Plain language in the CMS.** Admin labels, help text, empty states, and
   error messages must read like a colleague explaining what a button does,
   not a database field name. See `.claude/skills/cms-plain-language/`.
3. **No duplicated logic.** Anything both `apps/web` and `apps/admin` need,
   pricing, discount math, inventory rules, formatting, lives in
   `packages/core` (or the relevant shared package). Never copy-paste it.
4. **Every feature ships with tests.** New logic in `packages/*` needs unit
   tests. New API routes need an integration test for the happy path and the
   main failure path. See `docs/TEST_PLAN.md` for what's already expected.
   `npm run build` runs tests first (see Hooks), don't bypass with `--no-verify`.
5. **Never commit secrets.** Real values go in `.env.local` (gitignored). Keep
   `.env.example` in sync when a new required variable is added.
6. **Follow the schema conventions in `docs/DATABASE_SCHEMA.md`**, soft
   deletes on customer-facing entities, price snapshots on order lines, an
   audit-log entry for admin actions that touch money, inventory, or access.
   Don't skip these for speed.
7. **Don't invent scope.** If a request implies a decision that isn't in
   `docs/OPEN_DECISIONS.md` or already approved, flag it instead of guessing.
8. **Never improvise storefront design.** `apps/web` follows Figma exactly,
   see `docs/OPEN_DECISIONS.md` for the Figma Dev Mode MCP connection. If the
   MCP isn't connected yet, or a specific screen/component genuinely isn't in
   the Figma file, stop and get explicit approval on the layout/design
   approach before writing UI for it. Don't fill the gap with a plausible-
   looking design and move on, `apps/admin` has no design system so this
   rule is `apps/web`-only.

## Frontend implementation gotchas (apps/web)

Learned the hard way while building out the Collection and About Us pages,
read before assuming something that looks broken is a missing asset.

- **Figma exports bake in ancestor backgrounds.** An SVG export of a
  decorative node from the Dev Mode MCP often embeds a flat placeholder rect
  (`#D4D4D4`), the full page background, and the local frame's background as
  leading `<rect>` elements before the actual artwork. Invisible when the
  asset happens to sit on a matching-color section, but shows as a visible
  box the moment it's placed over a photo. Strip every leading `<rect>`
  before the real content group. PNG raster exports have the same failure
  mode as an oversized canvas with the real asset shrunk into a corner,
  re-export tightly cropped to the node's own bounds instead of trusting the
  first export.
- **`next/image` lazy-loading blind spot inside horizontal scroll.** Default
  lazy loading uses an IntersectionObserver against the browser viewport,
  which never fires for an element positioned off-screen to the _right_
  inside an `overflow-x-auto` row. It stays blank until the row is scrolled
  far enough to bring it on-screen. Set `loading="eager"` on any image that
  can sit inside a horizontally-scrolling row.
- **`overflow-x-auto` alone forces `overflow-y: auto` too** (CSS Overflow
  spec: an axis left `visible` while the other isn't computes to `auto`).
  This clips any absolutely-positioned decoration that intentionally hangs
  outside its own box, a common Figma pattern, if that decoration is a
  descendant of the scroll container. Either pad the scroll container to
  give the overhang room, or pull the decoration out as a sibling instead of
  a child.
- **Next.js dev image cache lives at `apps/web/.next/dev/cache/images`**
  (not the classic `.next/cache/images`). Replacing a static file under
  `public/` and still seeing the old version after a hard reload means this
  cache is stale, not the browser, delete the directory.
- **Figma layer/text names can be stale.** A text node's `name` in Dev Mode
  MCP metadata sometimes reflects an earlier duplicated layer, not its
  current content (a reviews heading named "Transform Your Health" actually
  read "Chosen by 1000+ everyday movers" on screen). Confirm with an actual
  screenshot before trusting a metadata dump.
- **Shared horizontal-scroll UI** lives in
  `apps/web/app/_components/ScrollCarousel.tsx` (progress-track + thumb, not
  a native scrollbar), reuse it for any new scrolling row instead of a bare
  `overflow-x-auto` div.

## Standing conventions (added 2026-09-30 audit)

- No em dash (long dash) anywhere: code, comments, UI copy, docs, seed data. Use a comma, period, or two sentences.
- Rate limits use `createLazyLimiter` (`packages/core/src/rateLimit/lazyLimiter.ts`), not a fresh Upstash setup.
- Admin lists page with `apps/admin/app/_lib/pagination.ts` plus `AdminPager`, never a bare `take: N`.
- Every admin list has filters (owner, 2026-12-09): `AdminFilterBar` with `FilterSearch` / `FilterSelect` / `FilterDates`
  (kit), values in the link, read with `filterText` / `filterOneOf` / `filterDate` / `istDayRange` (core
  `admin/listFilters.ts`), filtering done in the database, and the pager gets the same params. A CSV export exports only
  the filtered rows (same filter reader as the page, see `insiders/_memberFilters.ts`).
- State changes (orders, and later shipments, payments, invoices) use a transaction with a compare-and-set
  on the old status, and write history and audit rows in the same transaction.
- Orders, checkout, payments, coupons, returns, pre-orders and delivery (iThink, section 19) are built and live (see
  `docs/COMMERCE_BUILD_PLAN.md`). GST invoicing is built (admin Invoices, see Current phase) and CRM is not built. Do not start CRM or add schema for it
  without an approved plan.

## Databases and migrations (added 2026-10-01)

- Local and production use DIFFERENT databases. Never infer they match from
  `.env` files: every local env file points at the dev DB, and prod values live
  only in Vercel project env vars. Do not claim "shared DB" without seeing both.
- The Prisma CLI reads `DIRECT_URL` (see `packages/database/prisma.config.ts`),
  not `DATABASE_URL`. A plain `prisma migrate deploy` only migrates the dev DB.
- After any schema change, the prod DB must be migrated before or with the
  push, or the deployed code fails on the missing column. Ask the user for the
  prod `DIRECT_URL` (never paste or print it) and have them run
  `DIRECT_URL="<prod>" npx prisma migrate deploy` from `packages/database`.
- Vercel builds skip DB integration tests (`packages/config/vitest/base.ts`
  clears `DATABASE_URL` when `VERCEL` is set). Run `npm test` locally for those.
- Root `prebuild` was removed: `turbo build` already depends on `test` and
  `typecheck`, so it ran everything twice.

## Dev DB is free to change, prod is in pre-order mode (added 2026-10-12, updated 2026-12-10)

- Owner confirmed: the dev DB (every local `.env*`) can be freely changed for testing, for example flipping
  `SiteSetting.siteMode` to LIVE to see gated pages, reseeding, or trying schema changes. Local dev runs in
  LIVE mode for the non-waitlist build-out. Never read or print waitlist entries or other customer personal data, even
  from the dev DB, use counts only.
- Prod moved from WAITLIST to PREORDERS on 2026-12-10 (owner): the storefront is public and real shoppers place
  pre-orders, so every push reaches customers. `/ontheway` now sends visitors to the homepage (keeping link tags) whenever
  the site isn't in WAITLIST mode. Flipping to LIVE (normal shop) is the owner's call (admin Settings, site mode).
  Collection, product and journal pages are prebuilt, so check them after any flip. Push to `main` only when asked, and
  run no prod migration without the owner.
- The header nav is the same on every page (owner, 2026-11-24): the Homepage links, built by `navLinks()` in
  `apps/web/app/_components/navLinks.ts` (names, order and hidden links from admin Site text) and passed by `SiteHeader`
  to `MobileNav`. Figma still differs per page for the newsletter headline and Instagram note/arrow, use the
  `SiteFooter homeHeading` and `InstagramGrid` position props.
- Collection pages all use the illustrated "Shop all" header with the category's name; the hand-drawn circle is the shared
  `HandDrawnOval` (stretches to any word). Category banner uploads were removed from admin (`Category.imageUrl` unused). Capture screenshots per section
  after scrolling (full-page captures miss lazy images and SVGs). Details in `docs/FIGMA_AUDIT.md`.
- Audit standard for `apps/web` against Figma: every illustration, artwork, image, button and copy line must
  match the frame exactly, at desktop and mobile widths. Compare live screenshots section by section, not by
  reading code.

## Admin conventions (added 2026-10-21)

- Every admin page starts with `PageHeader` (title, description, back link, one primary action). Empty lists use
  `EmptyState`, form fields use `Field`, link-looking buttons use `LinkButton`. No `neutral-*` classes, raw `<table>`s or
  raw inputs, use the kit in `apps/admin/app/_components/ui`.
- Confirmations and success or error messages go through `useConfirm()` and `useToast()`, never `window.confirm` or `alert`.
  A form or detail that doesn't need its own page opens in `AdminDialog` (native `<dialog>`, in the kit).
- Waitlist signups and Insiders are the same people. Admin calls them Insiders (Insiders > Members, `/waitlist` redirects);
  the storefront says "waitlist" only on the pre-launch page.
- Get the signed-in staff member with `getCurrentStaff()` (`app/_lib/session.ts`) or `requirePageSession()`. Both share one
  cached lookup per request, do not add new per-page staff or permission queries.
- Pages with sections use URL tabs (`AdminTabLinks`, `?tab=`) and load only the open tab's data. A page has no `loading.tsx` of
  its own unless it needs a special one, the root `app/loading.tsx` covers it.
- Edit forms put Save top right in `FormBar` (kit), pinned while the form scrolls: first child of the form's `AdminCard`, or
  `standalone` above a form made of several cards. It must sit directly in the tall container (pass grid spans via `className`,
  never wrap it in a div) or it can't stay pinned. Pop-up dialogs and one-row actions keep their buttons where they are.
- Edit forms keep Save disabled until a field changes: keep a `baseline` in `useState` (not `useRef`, lint forbids reading refs in
  render), compare a JSON snapshot, update the baseline after a successful save.
- Saving site settings pings the storefront to revalidate (`triggerCatalogRevalidate("site-setting")`). Anything else the web app
  caches that admin edits should be revalidated the same way.
- Products and other customer-facing rows are soft deleted. Admin lists, inventory and counts must filter `deletedAt: null`.
- A product with no photo shows the shared backup tile (`ProductImage` in web, `SafeImage` in admin). Never seed placeholder
  photo rows.
- Blog analytics events go through `TrackedLink` (typed events in `apps/web/lib/analytics/events.ts`). Admin Visitors has a
  "Blog posts" report (`getBlogReport`).
- The admin has no Figma, dropdown chevron and pointer cursor are global CSS in `apps/admin/app/globals.css`.

## Responsive system (added 2026-10-01)

- `1rem` is fluid (see `apps/web/app/globals.css`). Desktop (>= 768): 1440px frame = 16px, scales
  with viewport width up to 1440, then holds at 16px and content is capped (90rem) and centered. Mobile (< 768): 390px frame
  = 16px, bounded 13 to 18px. So every size in `apps/web` is rem, never raw px (1px hairlines only).
- One mobile/desktop switch: the `desk:` breakpoint (768). `sm/md/lg/xl/2xl` are removed on purpose.
  Use `max-desk:` for "below desk" overrides on elements whose base class sets `display`.
- Use `@/_components/ScaledImage` instead of `next/image` directly. It sizes `width={N}` in rem so
  logos and decorations scale with the layout.
- Decorations (arrows, underlines, stamps) must show at every width. Where a mobile Figma frame exists
  (Homepage 761:4763, About, Waitlist) copy its absolute offsets (left as %, top in rem). Collection has
  no mobile frame, its hero decorations are a scaled adaptation of the desktop frame.
- Text floors: `text-[length:max(Nrem,11px)]` keeps small copy readable when the desktop layout is
  scaled down (tablet and 150% zoom).
- Check with `npm run test:e2e` (`e2e/responsive.spec.ts`): 12 widths, overflow assertions, screenshots in
  `e2e/shots/` (gitignored). Dev DB must be in LIVE site mode for non-waitlist pages.

## Visitor analytics (added 2026-10-07)

PostHog Cloud (US, project 649503), cookieless. The storefront sends events, our DB stores
attribution on signups, the admin `/analytics` page reads reports back. Full privacy notes are in
`docs/SECURITY_AND_DPDP.md` ("Visitor analytics").

- **Send side (`apps/web`):** `AnalyticsProvider` (mounted in the root layout) boots PostHog after
  first paint and sends pageviews by hand so the first one already carries `page_type`, `visit_id`
  and first-touch `ft_utm_*` / `ft_referrer_host`. Events go through the same-origin `/ingest`
  rewrite (`next.config.ts`; `proxy.ts` lets `/ingest` through the waitlist gate and keeps the query
  string when it redirects, so tagged links keep their UTMs). Nothing loads if
  `NEXT_PUBLIC_POSTHOG_KEY` is unset, which is why local dev stays quiet unless it is added.
- **Add an event:** declare it in `apps/web/lib/analytics/events.ts` first (typed), then call
  `track()` or use `<TrackView>`. **Never send anything a visitor typed.** Forms use
  `useFormTracking(name, FIELDS)` with a module-level constant fields array.
- **Read side:** `packages/core/src/analytics/` (`posthogClient`, `queries`, `attribution`,
  `utmBuilder`, `sourceLabels`). Queries are HogQL sent on ONE line (`runHogql` collapses
  whitespace: multi-line copies silently dropped rows on PostHog's side). Filter by
  `properties.environment`; use `properties.visit_id`, not `$session_id` (cookieless mode).
- **Admin (`apps/admin/app/analytics`):** reports are cached 60s in production via
  `unstable_cache` (`_data.ts`, the only cache; core has none), no caching at all in `next dev`.
  Each report returns `{ data, fetchedAt }` so the page can show when PostHog was really asked.
  The "Refresh numbers" button clears the cache, limited to 6 per minute per staff member. Gated by
  `waitlist:view`. Link builder at `/analytics/links` (fixed channel list in `utmBuilder.ts`, page
  picker includes active products, campaign field suggests names already used on signups).
  Every link made is saved in `TrackedLink` (upsert on `url`) and listed under the builder with
  Copy and Remove.
- **PostHog speed (measured 2026-10-07):** an uncached query takes about 5s, a cold page fires about
  9, PostHog queues beyond about 6, so a cold load is 5 to 10s. Capping concurrency made it worse
  (tried 1, 2, 3, 6). `runHogql` times out at 20s and the page sets `maxDuration = 30`.
- **Single days (owner, 2026-12-16):** Today, Yesterday and "Pick a day" (any day in the last year, India time)
  sit beside Last 7/30/90 days on both tabs; `?day=YYYY-MM-DD` wins over `days`. Window logic in core
  `analytics/range.ts` (`rangeWindow`, `parseAnalyticsDay`); PostHog gets `toDateTime({range_from}, 'UTC')` bounds,
  Prisma reports (signups, sales) the same window. A single day shows page views per hour instead of per day.
- **Signups and page filters:** signups are not tied to a page, so with a page filter on, the
  Sources and Locations reports hide the signup columns (`signups: null`, `signupsHidden`).
- **UTM casing:** visits carry raw link values, signups are stored as slugs, so `mergeSources`
  slugifies both sides before matching. Keep it that way.
- **Gotcha (cost a debugging round):** do NOT put `key` on each `<Suspense>` to re-show skeletons on
  filter change. React keeps the old section on screen next to the new one, so numbers look stuck.
  Key a wrapper `<div>` around all sections instead (see `analytics/page.tsx`). Also, React keeps
  old content during a navigation, so `_shell.tsx` swaps the report area to placeholders while a
  filter is pending.
- **Env vars:** web `NEXT_PUBLIC_POSTHOG_KEY` (`phc_`, public), `POSTHOG_INGEST_HOST`
  (`us.i.posthog.com`). Admin `POSTHOG_PROJECT_ID`, `POSTHOG_HOST` (`https://us.posthog.com`), the
  access key as `POSTHOG_PERSONAL_API_KEY` or `POSTHOG_ALLACCESS_TOKEN` (`phx_`, secret). Local admin
  sets `POSTHOG_ENVIRONMENT=development` to see local test events, never set it on Vercel. The
  project's "Cookieless server hash mode" must stay ON in PostHog or events are silently dropped.
- **Known limits:** visitor location in PostHog is empty (cookieless strips the IP before GeoIP);
  signup location comes from Vercel IP headers on `WaitlistEntry` (`country`, `region`, `city`).
  WhatsApp and outreach only show by name when the link carries a UTM.

## Tech stack (see docs/OPEN_DECISIONS.md for what's still open)

- Next.js, App Router, TypeScript (strict)
- Turborepo monorepo
- PostgreSQL + Prisma
- Redis (Upstash), OTP throttling, sessions, caching
- Tailwind CSS + a small headless component layer
- Vitest + React Testing Library (unit/integration), Playwright (e2e)
- Payments: Razorpay (live, Standard Checkout, server capture, webhook). Sign-in codes: email via Resend, SMS via
  MSG91, WhatsApp via Gupshup (all real on prod). The static `OTP_STATIC_CODE` is only a fallback when neither phone
  provider is ready, and is refused on live prod (removed from the prod web project 2026-12-11, never add it back)
- Delivery: iThink Logistics (orders and Insider cards, webhook for status)
- Hosting: Vercel; Vercel Postgres for data, Vercel Blob for images/uploads, confirmed
- Amazon reviews: paid third-party aggregation service (confirmed route; vendor not yet picked)
- Figma: Dev Mode MCP server connected live in Claude Code (not static exports)

## Repository layout

```
apps/
  web/      -> customer storefront (Figma-strict UI)
  admin/    -> internal CMS (plain design language, help-text-first)
packages/
  database/ -> Prisma schema + generated client, single source of truth for the DB
  core/     -> shared business logic: pricing, discount engine, inventory rules,
               order state machine. Framework-agnostic, heavily unit tested
  auth/     -> OTP issuance/verification, session handling, RBAC checks
  ui/       -> headless/shared primitives only (not themed), each app layers
               its own look on top
  emails/   -> transactional email templates
  config/   -> shared eslint/tsconfig/tailwind config
docs/       -> architecture, schema rationale, test plan, security notes, open decisions
.claude/    -> Claude Code settings, hooks, project-specific skills
```

## Commands

- `npm run dev`, run both apps locally
- `npm run build`, runs `prebuild` (tests + typecheck) first, then builds both apps
- `npm test`, unit + integration tests across all packages
- `npm run lint` / `npm run typecheck`

## Where things live

| Feature                                 | Lives in                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| Product browsing, PDP, cart, checkout   | `apps/web`                                                                            |
| Coupon / discount rule engine           | `packages/core`                                                                       |
| OTP signup/login, RBAC checks           | `packages/auth`                                                                       |
| Product/category/inventory/review admin | `apps/admin`                                                                          |
| DB schema & migrations                  | `packages/database`                                                                   |
| Order status timeline / tracking        | `packages/core` (state machine) + `apps/web` (display)                                |
| Visitor analytics (events, reports)     | `apps/web/lib/analytics` + `packages/core/src/analytics` + `apps/admin/app/analytics` |

## Docs index

- `docs/RELEASE_NOTES.md`, what changed and what is live, newest first, in plain words. Add an entry with every release.
- `docs/SHOPIFY_BUILD_PLAN.md`, the plan to move the store to Shopify after the pre-order campaign (owner told the
  client 2026-12-14), one checklist per module, written for Shopify AI.
- `docs/SITE_TEXT_PLAN.md` (approved plan and phase status) and `docs/SITE_TEXT_GUIDE.md` (staff how-to) for Site text.
- `docs/ARCHITECTURE.md`, module boundaries, request flow, why the monorepo split
- `docs/DATABASE_SCHEMA.md`, entities, relationships, and the reasoning behind them
- `docs/TEST_PLAN.md`, required unit/integration/e2e cases by feature area
- `docs/SECURITY_AND_DPDP.md`, encryption, consent, data-subject rights
- `docs/OPEN_DECISIONS.md`, the one list of open items: owner set-up, waiting on outside services, decisions, design gaps
- `docs/EMAIL_PLAN.md`: the original email plan (history; Resend is live and sends every email now)
- `docs/COMMERCE_BUILD_PLAN.md`: the approved commerce build (Insider codes, coupons, sign-in, cart, checkout,
  account, returns, Razorpay, pre-order, GST invoices in section 21). Read it before any of that work; it has the progress log, coupon safety
  rules and UX/messaging standards.

## Current phase

**Status (updated 2026-12-14).** Everything below is pushed and live unless marked otherwise; prod and dev are migrated
(latest migration `20261222100000_site_text`). Prod is in PREORDERS mode since 2026-12-10: the storefront is public and
takes real pre-orders. **Every open item lives in
`docs/OPEN_DECISIONS.md`** (owner set-up, waiting on outside services, decisions, design gaps, loose ends). Keep it
current instead of adding pending lists here.

What's live (details in `docs/COMMERCE_BUILD_PLAN.md`, newest last):

- Storefront pages from Figma: Homepage, Collection, PDP, About Us, Contact Us (`/contact`, admin Messages), Blogs
  (`/journal`), `/insiders` signup. Audited against Figma 2026-10-13, see `docs/FIGMA_AUDIT.md`. Collection, product and
  journal pages are prebuilt and revalidated every 60s.
- Admin CMS: catalog, inventory, orders and returns, coupons, staff and roles, reviews, marketing content, blog editor,
  analytics (PostHog), Insiders (members, applications, printed cards, ship cards, email, WhatsApp sends), WhatsApp
  templates, Text messages log.
- Commerce (pushed 3650c51 onward): Insider codes, coupon builder, sign-in by email, phone (SMS via MSG91, WhatsApp via
  Gupshup) or Insider ID, cart, checkout with Razorpay and COD, account, returns, staff order tools.
- Printed Insider cards (85af9e4): 500 pre-made codes in `InsiderCode`; the Insider email is sent only from admin.
- Pre-orders through the bag, paid in full (owner, 2026-12-09; the reserve/balance/nudge/credit flow was removed).
  Laps (campaign tiers) can be "Insiders only" (`PreorderTier.insidersOnly`, owner 2026-12-10): Insider week is the
  first lap, only Insiders can check out and the lap % is their whole discount (no Insider % on top); later laps are
  open to everyone and Insiders add their usual %. One rule, `lapPricingFor` (core `preorders/campaign.ts`), is used by
  the bag, shop prices and the admin preview. Anyone can fill a bag; non-Insiders in Insider week get
  `InsidersOnlyPopup` at checkout (apply on /insiders, owner approves).
  Pre-orders are not sent to iThink automatically: staff send them from the order page when stock is ready. Deposit
  columns, `RESERVED` and the three `PREORDER_*` WhatsApp enum values stay in the DB until a clean-up migration after
  launch (`RETIRED_PURPOSES`). Invite-only Insiders with invite rewards (switch in admin). Sections 14a and 20.
- iThink Logistics (0b9c350, fdc5f69, ec1b73d, 9026df1): cards and orders booked automatically, PIN check at checkout,
  shipped and delivered emails, staff paste tracking numbers when iThink doesn't return one, and the webhook
  `POST /api/webhooks/ithink` (Bearer `ITHINK_WEBHOOK_TOKEN`, web) that re-checks with Track Order. Waiting for iThink
  to connect it and enable Order Details. Section 19.
- Admin photo uploads shrink in the browser first (`apps/admin/app/_lib/imageUpload.ts`, 75f94cd): Vercel refuses
  request bodies over 4.5MB, the server limit is 4MB.
- Round 2026-11-28 (24c5d6e to efa469c, live): refund email, failed deliveries (NDR), return pickups, COD money page,
  newsletter sending with one-click unsubscribe, PIN autofill, Insiders tabs reordered (Overview first). First real
  checks are listed in `docs/OPEN_DECISIONS.md`.

- Meta pixel (2026-11-30): PageView on every page and Lead on each new waitlist or Insider signup, sent from the
  browser (`apps/web/app/_components/MetaPixel.tsx`) and from the server (Conversions API,
  `packages/core/src/analytics/metaConversions.ts`) with one shared event id. Env on the web project:
  `NEXT_PUBLIC_META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`, optional `META_TEST_EVENT_CODE`. Shop events come when prod is LIVE.
  The pixel is on unless the visitor taps Decline on the cookie bar (owner, 2026-12-04; it was opt-in from 2026-11-30 and
  Meta saw only about 12% of ad visits). `CookieBanner.tsx`, `lib/analytics/consent.ts`.
  Prod privacy page has the Cookies and Meta sharing text (2026-12-01, matches `defaultLegalContent.ts`). Legal text
  lives in the DB per environment: changing the defaults does not change prod, edit it in admin.
- Meta tracking round (2026-12-16, marketing team saw no Add to Cart): every shop step goes to Meta twice, from the
  pixel and from our server, with one event id so Meta keeps one. Steps: ViewContent, Search, AddToCart (product page
  and product cards, which sent nothing before), InitiateCheckout, AddPaymentInfo, Purchase, Lead (waitlist, Insiders,
  newsletter), Contact, CompleteRegistration (new account at sign-in), plus server-only `OrderDelivered` and
  `OrderCancelled` (custom, `system_generated`, only after a sale Meta heard about). Pieces:
  - Core: `metaShop.ts` (browser-safe, `@onwei/core/meta-shop`: one builder for the numbers both copies send),
    `metaEvents.ts` (`sendMetaEvent`, the one server sender; `metaUserForCustomer` for matching; `metaProductView`),
    `metaPurchase.ts` (`sendMetaOrderEvent` for Purchase, delivered, cancelled), `metaConversions.ts` (payload,
    hashing and Meta's cleaning rules for name, city, state, PIN, country).
  - Web: forms send `metaEventId` with their own request (cart, quick add, place, contact, newsletter, verify-otp)
    and the route calls `sendMetaFromRequest` (`app/api/_lib/metaServer.ts`, after the response). Events with no
    request of their own (product view, start checkout, search) post to `/api/meta/event` (three names only, rate
    limited, prices worked out on the server) via `metaTrackWithServer` or `<MetaEvent server>`.
  - The pixel loader is in the page `<head>` (`MetaPixelHead`), skipped after Decline; `MetaPixel` sends later page views
    (one per new address) and starts the pixel if Decline is undone.
  - Advanced matching: `/api/auth/session` sets `onwei_mm` (hashed details only, 30 days; cleared on sign-out and
    Decline); the loader passes it to `fbq("init")`. Ad landings (`fbclid`) get `_fbc` and `_fbp` set by `proxy.ts` for
    90 days (only on those responses: a Set-Cookie on every page would stop caching).
  - Admin sends delivered and cancelled events too, so the admin Vercel project needs `NEXT_PUBLIC_META_PIXEL_ID` and
    `META_CAPI_ACCESS_TOKEN` (same values as web).
  - Testing locally: the dev `.env.local` holds the real token, so browser tests block `facebook.net` and strip
    `metaEventId` from requests, or nothing test-made reaches the marketing team's data.
  - Stage 3 (2026-12-16, migration `20261224100000_meta_tracking`): every server send is recorded in `MetaEventLog`
    (`prismaMetaStore`, core `analytics/metaLog.ts`; one row per event name + id, so a step that already reached Meta is
    never sent twice). Sends Meta refused with 5xx/429 or that never arrived are `RETRYING` and resent by the hourly
    cron `/api/cron/meta-resend` (10 min, 1, 3, 12, 24 h; gives up after 6.5 days); rows older than 30 days are
    deleted. Admin Audience > Meta ads tracking (`/meta-tracking`, `waitlist:view`; codes need `settings:manage`)
    shows counts, problems, the test code and domain verification code (`MetaSetting`), and the catalog link.
  - Test mode: only browsers opened with `?meta_test=on` (cookie `onwei_meta_test`, one day, set by `proxy.ts`) send
    with the saved test code; real shoppers never do (a test code keeps events out of ads numbers). The flag rides on
    `MetaAdsContext.test`, so a test checkout's Purchase is a test event too.
  - Domain verification: `MetaDomainTag` (root layout `<head>`) prints the saved code; saving pings the storefront.
  - Catalog feed: `/feeds/meta-catalog.csv` (`buildMetaCatalog`, core `catalog/metaCatalog.ts`), one row per product
    with the product id (same as event `content_ids`), MRP as price, today's shop price as sale price, "preorder"
    while a lap is open; products with no real photo are left out (listed on the admin page). Cached an hour.
- Homepage reviews number and the homepage and Shop all videos are edited under Website content, Homepage sections,
  "Reviews number and videos" tab (`/api/content/homepage-settings`, `content:manage`), not Settings (owner, 2026-12-02).
  Shop all plays a wide YouTube video on computers and a Short on phones, like the homepage (`YouTubeVideo`).
- Waitlist page order (owner, 2026-11-30, differs from Figma on purpose): the signup form sits beside the "Join the
  movement" box, the animated cards (`WaitlistCards`) sit beside the photo.

- Product page rework (client feedback and content sheets, 2026-12-09/10): title line, price block with MRP and Insider
  price, feature chips, Add to cart plus Pre-order now / Buy now, warranty line to `/warranty` (Legal pages), per-product
  pre-order line, score bars (`Product.ratings`, replaces power/spin/control), per-product FAQs (falls back to general),
  trust strip per category (Categories page; `SiteSetting.trust*` columns unused), "Find your wei" from
  `Product.compareRows`, review photos and videos. Anyone can fill a bag; the Insider check for pre-orders is at checkout.
  Header search at `/search` (products only).
- One price per product (owner, 2026-12-10): a variant's price is the MRP. Every discount (launch price, coupons, Insider
  %, pre-order laps) is set on Coupons and discounts and run by the one engine. Shop prices (product page, cards, search,
  related, comparison) come from `loadShopPricing` / `withShopPrices` in core, which feed automatic offers for everyone
  (and Insiders, for the Insider line) into `priceCart`. Never add a second price or discount field on products.
- The real catalog is the 3 Pilates mats and 3 Pickleball paddles from the client's sheets, loaded with
  `packages/core/scripts/import-product-sheets.ts` (reads `DIRECT_URL`, dry run unless `--apply`).
- Warranty (owner, 2026-12-10): `/warranty` shows the client's policy (Legal pages, standard text in
  `defaultLegalContent.ts`; `packages/core/scripts/reset-legal-page.ts warranty` puts it on a database) and a claim form.
  Photos and videos upload from the browser straight to Blob (`/api/warranty/upload`, `warranty/` folder, 50MB, presigned
  uploads via OIDC: the web project has `BLOB_STORE_ID`, not a read-write token); claims are `WarrantyClaim` rows, handled in admin Warranty claims
  (`customer:view`), with an email alert to the contact address.
- Prisma's migrate tool can fail on flaky networks where normal connections work: `packages/database/scripts/
apply-migrations.mjs` applies pending migrations the same way (dry run unless `--apply`).
- Percentage discounts round UP to whole rupees (`roundDiscountToRupee` in the pricing engine, owner 2026-12-10), so
  no price shows paise. Gift items (mystery boxes) are products marked "Gift only": hidden from shoppers, tracked on
  Inventory (Gift label, Type filter), reserved with each order that gets them.
- Launch audit fixes (2026-12-10): header free-shipping amount reads shop settings; bag shows a Total line and, in
  Insider week, "Sign in to check out"; the launch pop-up closes once someone adds to the bag; the phone pre-order banner
  is one compact line; the phone menu is a hamburger next to the squiggle (logo links home).
- Legal compliance (owner, 2026-12-10, Companies Act s.12(3)(c) + Rule 26, E-Commerce Rules 2020): company name, CIN,
  registered address and Grievance Officer are admin Settings fields; `CompanyInfo` on Contact shows name, CIN and address (no footer strip, owner
  2026-12-11: the footer has the copyright and a Contact Us link), `GrievanceOfficer` shows on Contact, Terms and Refunds. All hide until filled in.
  `/refunds` (Shipping, Cancellation and Refunds, a Legal page) is the footer's Return Policy link. Contact and warranty
  submissions get an automatic acknowledgement email (48 hours / one month). Products have a country of origin field.
- WhatsApp order updates (owner, 2026-12-10): `ORDER_CONFIRMED`, `PREORDER_CONFIRMED`, `ORDER_SHIPPED`,
  `ORDER_OUT_FOR_DELIVERY`, `ORDER_DELIVERED`, `ORDER_CANCELLED`, `ORDER_REFUNDED` in admin WhatsApp templates, each off
  until a Utility template is picked and switched on. One sender, `sendOrderWhatsApp` (core
  `messaging/whatsapp/orderMessages.ts`), called beside the matching email; a View order button link is
  `https://www.onwei.in/account/orders/{{1}}` filled with the order number. Checkout always takes an email now (filled in
  with Edit for Insiders), so every confirmed order gets its email.
- Review sections (homepage wall, collection, product page) are hidden when there are no reviews (owner, 2026-12-10).
- Review request email (owner, 2026-12-10): a daily cron (`/api/cron/review-requests`, 11:00 IST) emails orders delivered
  5 to 30 days ago, once (`Order.reviewRequestedAt`). Stars link to `/review?t=...&rating=N` (signed with
  REVIEW_LINK_SECRET or SESSION_JWT_SECRET); reviews save as source EMAIL, Verified, unapproved, one per product per order
  (core `reviews/reviewRequest.ts`).
- Payments never refund themselves (fixed 2026-12-10): checkout and the Razorpay webhook (payment.authorized,
  payment.captured, order.paid) report the same payment at once; `markOrderPaid` locks the order row and re-checks the
  payment inside the lock. A late or second payment is flagged on the order (`needsAttention`) for staff to refund.
  Before the fix the second report refunded the only payment while the order stayed Confirmed.
- "Ask to pay again" (admin order page, `order:refund`): a Razorpay payment link for what's owed on an open online order
  (`requestRepayment`, core `commerce/repayment.ts`), sent by Razorpay by SMS and email; the webhook event
  `payment_link.paid` records it on the order (`recordRepayment`). That event must be ticked in Razorpay's webhook
  settings.
- Money safety (audit 2026-12-10, `moneyFlows.audit.test.ts`): `refundPayment` reserves the money (PENDING refund row, order
  locked) before calling Razorpay, refunds from payments with money left, undoes on refusal; failed refunds (webhook) are
  put back and flagged. Anything needing a person goes through `flagOrder` / `alertStaff` (core `commerce/attention.ts`):
  notes are added not overwritten, the dashboard and Orders "Needs a look" filter count them, staff get an email. The
  clean-up cron asks Razorpay before cancelling an expired order (checkout and bag skip online orders), the webhook answers
  503 when it can't check a payment so Razorpay retries, the Razorpay window closes a minute before the hold ends.
- Customers cancel their own order from My Account any time before it ships (owner, 2026-12-10): `cancelOrderByCustomer`
  (core `adminOrders.ts`) shares the staff cancel (courier booking first, stock back, coupons released, full online
  refund), sends the refund email and Cancelled/Refund WhatsApps, and staff get an alert email. Audit rows are SYSTEM
  with the customer named.
- Launch-day round (2026-12-10, `1ed7f95` to `d324755`):
  - Checkout is one page (address, payment and Pay under the summary); pre-orders go straight to Razorpay. Razorpay gets
    the checkout email, name, phone and order number on every payment. Signed in by email, the phone fills from the
    Insider signup.
  - Every cancelled order emails the customer (by them or staff), with the refund in the same email. Order emails fall
    back to the account or Insider signup email. Staff get a designed new-order alert sent as Onwei Orders.
  - Footer shows YouTube and Spotify (Settings links). Admin Orders list shows name, email and phone.
  - Header search (`SearchLink`, client): the magnifier opens a small box under the header, Go goes to `/search` (title is
    the word searched, its own box only when opened empty).
  - My Account shows the Insider card (`app/account/InsiderCard.tsx`, drawn like the printed card, member's code on it,
    no discount % line: the % changes by lap).
  - Shop all "Find your wei" quiz box is off unless `SiteSetting.showFindYourWei` is on (Website content, Homepage
    sections, "Reviews number and videos"; owner: keep off until the quiz exists).
  - Collection promo photo is the last slide on phones for both sports (`PromoTile className`).
  - Product photo zoom: hover magnifier on computers, swipeable photos with dots on phones, full-screen `PhotoViewer`
    (native `<dialog>`, `react-zoom-pan-pinch`) for gallery and review photos; event `product_image_zoomed`.
  - Printed Insider cards: "Make more cards" (Insiders > Printed cards, `fillInsiderCodePool({ addCount })`, route
    `printed-cards/batch`) adds a numbered batch on top of the pool, members without a card first; each batch downloads
    on its own (`export?from=&to=`, batches read from the audit log by `listCardBatches`).
  - Loading (owner: page changes felt frozen, then abrupt): `NavigationLoader` (root layout) shows a thin navy progress
    bar along the top and a small `SquiggleLoader` pill at the bottom from a tap until the next page arrives (120ms
    delay, `data-no-loader` opts a link out). The page is never faded (2026-12-15: the old 50% fade read as "the site
    broke" on slow phones). `loading.tsx` placeholders (`LoadingBlocks`) for My Account, order page, checkout
    and search; account orders, addresses and invites load in their own Suspense. Product photos still loading fade in.
    Reduce-motion pulses instead.
  - The pre-order banner is server-rendered (`SiteHeader` passes `cachedPreorderStatus()` as `initial`), so it no longer
    pops in and pushes the page down. The launch pop-up fades and rises in (`.popup-backdrop-in` / `.popup-panel-in`).
  - Find your wei table on phones: pinned names sit on a solid strip, columns snap to them; desktop label 20.9375rem so
    three columns fit. Trust strip points stay on one line. Homepage shop tiles use the new paddle and mat photos
    (pickleball words at the top, 35% overlay).
- Site photos (owner, 2026-12-10): about 16 storefront photos (homepage banners, About photo, shop tiles, video covers,
  review wall photos, Shop all promos and video cover, Our story team photos, plank photo, contact photo) are replaced in
  admin Website content > Site photos. The list of spots is `SITE_PHOTO_SLOTS` (core `content/sitePhotos.ts`); each keeps
  its original file in `apps/web/public` as the fallback. Rows in `SitePhoto` (one per replaced spot: photo, optional
  phone photo, description, focus). Pages read `cachedSitePhotos()` and draw with `SitePhoto` (web). Hand-drawn artwork
  stays fixed. Add a new replaceable photo by adding a slot there, never a second mechanism.
- One-off data scripts (all read `DIRECT_URL`, dry run unless `--apply`): `packages/core/scripts/import-product-sheets.ts`
  (client product sheets), `reset-legal-page.ts` (standard legal text), `set-shipping.ts` (shipper boxes and product
  weights), `update-privacy-meta.ts` (Privacy, Cookies: what Meta receives since 2026-12-16), `fix-live-copy.ts` (stale legal text, sheet typos, admin@ to support@; run on prod and dev 2026-12-11, safe to
  rerun, lists leftover admin@ rows); `packages/database/scripts/apply-migrations.mjs` (backup for `prisma migrate deploy`).
- Every variant needs an Inventory row to show on the Inventory page: `ensureStockRows` (core) makes 0-stock rows; it runs
  when a variant is added, on import and when the Inventory page opens.
- While the site is in pre-order mode, joining Insiders always needs approval (`getEffectiveJoinMode`), even if the "Who
  can join" switch says Open. Sign-in: email gets the code by email; a phone number or WEI code gets it by WhatsApp or
  SMS (shopper picks), a WEI code to that Insider's phone, never email.

- Round 2026-12-11 (owner feedback from real shoppers, all live):
  - Interaction feedback is global CSS in `apps/web/app/globals.css` (base layer, zero-specificity `:where`): hand cursor,
    buttons tint with their own text colour on hover, text links underline, buttons shrink a touch when pressed (photo
    cards only dim: shrinking them broke swipes on Android), focus ring in `currentColor`. Classes: `ui-btn` (pill links,
    in `CTA_PILL`), `ui-icon` (footer socials), `ui-icon-box` (header search/account/bag: 44px tap boxes side by side).
  - Sideways rows: `DragScroll` (root layout) lets a mouse drag any overflow-x row; photos in links can't be dragged
    out. `ScrollArrows` (phones only) sits under every row (inside `ScrollCarousel`, or `targetId` for rows drawn in a
    page) and moves to the next cut-off card; it looks through `display: contents` wrappers (collection `SortedItems`).
  - Panels: one round chevron tab, `EdgeTab`. The bag summary folds with it (on the divider), checkout on phones pins
    the order summary and Pay to the bottom (folded by default), phone pop-ups close with it (`SheetHandle`).
  - Pre-order banner and pop-up follow the owner's own references (2026-12-11), not Figma: a slim navy ribbon (offer,
    "+N% extra for Insiders" in laps open to everyone from `PreorderPublicStatus.insiderPercent`, dates, laps as dots via
    `LapSteps`) and a one-screen pop-up (Site photo `preorder.popup`, offer card, "Ends in", laps, Pre-order now).
    Onwei fonts, no green dot. "Worth ₹X" is read from the lap's gift text (`giftParts`). The pop-up is centred on every
    screen (no bottom sheet), keeps the Figma confetti on the dimmed page, headline "You're invited to our launch!"
    (sentence case, owner's pick), "PS - these savings won't come around again.", sticker "INSIDERS ONLY +N% EXTRA
    DISCOUNT". Match the owner's reference wording and capitals exactly; fix only real grammar (reference "INSIDER ONLY"
    became "INSIDERS ONLY"). The photo is replaceable in admin (Site photos > Pre-orders); the figure is fixed art
    (`/images/preorder/player.svg`) until the owner sends the mat illustration.
  - Checkout: `CheckoutFlow` is keyed by account id, so signing in on the checkout page starts the form over with the
    shopper's email and address (it kept the empty values). Email falls back to the last order's (`lastOrderEmail`).
    Applied Insider ID shows small in the order summary, not as a box. Delivery date line sits in the summary.
  - Speed: phones saw 30 to 50s page changes that a refresh fixed (cause not found; server, DB region, DNS ruled out).
    `NavigationLoader` loads the page fully if a tapped page hasn't arrived in 6s, and hides itself first so the
    browser's own loading bar shows (keeping it up made a slow reload look stuck, 2026-12-15); that `slow_navigation`
    report goes as an instant beacon (`track(..., { beforeUnload: true })`). Every event carries `in_app` (instagram,
    facebook, webview, none; `inAppBrowser` in `lib/analytics/speed.ts`). `WarmPages` (root layout) prefetches the
    three shops and every header and footer link once the page is idle (skipped on Data Saver and 2G). A mouse drag
    along a row never starts the loader (`isDragReleaseClick` from `DragScroll`). Speed tracker events (only slow
    cases): `slow_navigation`, `slow_request` (bag and session calls), `web_vital` (poor only). Phone videos tap to play.
  - Admin Orders (Shopify/Amazon/Shiprocket style): tabs To ship, Pre-orders (paid, before the campaign's
    `expectedShipDate`; then they move to To ship), In transit, Delivered, Returns & refunds, Cancelled, Unpaid
    checkouts, All. Separate Payment and Delivery labels, rules and tab filters in core `commerce/orderBoard.ts`
    (`orderViewWhere`, `REAL_ORDER_WHERE`, `formatInr`). Unpaid checkouts (`UNPAID_CHECKOUT_WHERE`) never show in other
    tabs. `/orders/abandoned` redirects to that tab. Admin filter dropdowns and dates apply instantly
    (`FilterAutoSubmit` in the kit); shared `AdminStat` card.
  - Customers: tabs Bought (default), Signed in not bought yet, All; orders, spend, last order, first source, Insider.
  - Analytics: Meta shop events (ViewContent, AddToCart, InitiateCheckout, AddPaymentInfo, Purchase) from the browser;
    Purchase also from our server in `afterOrderConfirmed` (`sendMetaPurchase`, event id `purchase-ONW1021`, skipped when
    the shopper declined ad cookies). Orders save the buying visit's source (`utmSource`, `referrerHost`,
    `landingPage`...) and Meta details (`metaAds`). Admin Visitors has a "Shop and journeys" tab: funnel (PostHog events
    incl. new `payment_opened`, `purchase_completed`), journeys, products, sales by source (`salesReports.ts`).
  - Script `packages/core/scripts/sign-in-speed.ts` (read only) times WhatsApp and SMS sign-in codes;
    `copy-card-addresses.ts` copies Insider card addresses into existing accounts.

- Round 2026-12-11, afternoon (live, `f7ce07c` to `e3dc5d3`):
  - Resend is on Pro (50,000 a month, no daily cap): admin newsletter and Insider email senders default to everyone
    waiting. Do not bring back 100-a-day limits or hints.
  - `OTP_STATIC_CODE` is removed from the prod web project. Never add it back.
  - Shoppers see one contact address, support@onwei.in (owner): account page, Insider pages, legal defaults and prod legal
    pages. `EMAIL_REPLY_TO` is support@ on both Vercel projects; `INSIDER_EMAIL_REPLY_TO` stays Sakshi's address on
    purpose. admin@onwei.in is the staff login and order alert address only.
  - Signed out, `/account` and order pages show the sign-in box in place (`app/login/SignInScreen.tsx`), no redirect.
    After signing in, `LoginClient` refreshes the same page or `router.replace`s to `next` (never push plus refresh). The
    root layout wraps pages in `empty:min-h-dvh empty:bg-onwei-green`, so a page that redirects never flashes white with
    only the company line. Sign-in requests give up after 25s with a TIMEOUT message.
  - My Account tabs are client tabs (`app/account/AccountTabs.tsx`): all three panels load with the page, switching only
    updates `?tab=` with `history.replaceState`. Don't go back to link tabs (each tap rebuilt the page, showed the
    loader and jumped to the top).
  - Buttons that share one busy state show the loader only on the button pressed (`sendingVia` in `SignInPanel` and
    `InsiderAccessForm`, `pressed` in `ProductVariantPicker`). Keep that pattern for any form with two actions.
  - Admin Visitors: filters and Refresh on one row, two-column grid on wide screens, `AdminTable scroll` (kit: inner
    scroll with a pinned header) and `ScrollBox` for long lists, compact `Stat`. Form steps use plain field names
    (`FORM_FIELD_LABELS`, `FORM_DONE_LABELS` in core `analytics/queries.ts`); Products shows product names.
  - WhatsApp order update templates are drafted in `docs/WHATSAPP_ORDER_TEMPLATES.md` (owner submits to Gupshup as
    Utility).
  - WhatsApp is its own admin section (Audience > WhatsApp, `/whatsapp`): tabs New message, Sent messages, Automatic
    messages, Every message, each shown by permission. Old `/insiders?tab=whatsapp` links redirect. New message is a
    4-step flow (`whatsapp/_send.tsx`); the people list is Insiders and customers merged by phone (core
    `messaging/whatsapp/contacts.ts`), selected as "everyone in a filter minus unticked" or "only ticked". Rules in one
    place (`sendAllowed`): marketing only to Insiders (not unsubscribed) and customers who ticked WhatsApp offers;
    utility only to Insiders and buyers; STOP and not-on-WhatsApp always out; checked again per batch. Campaign
    batches are keyed by phone number. API paths stayed under `/api/insiders/whatsapp/*`.
  - Checkout has an optional, unticked "Send me offers and news on WhatsApp" box (hidden once agreed). It saves a
    `ConsentLog` MARKETING row (`recordWhatsAppMarketingConsent`); replying STOP withdraws it. Privacy text says so.

- Round 2026-12-12 (live): admin Settings > Sign-in codes switches email, SMS and WhatsApp codes on or off
  (`SiteSetting.signInEmail/signInSms/signInWhatsapp`, migration `20261218100000_sign_in_code_switches`, at least one on).
  Rule in core `otp/signInChannels.ts`; routes use `apps/web/app/api/_lib/phoneCodeDelivery.ts`: a switched-off channel goes by the
  other one, a failed WhatsApp code is sent again by SMS (same code), both phone ways off asks for email (`PHONE_OFF`).
  Sign-in boxes read `/api/auth/sign-in-options` (`useSignInOptions`). Product page photos on phones: arrows and a preview
  row; photo buttons dim instead of shrinking when pressed (shrinking stopped swipes). The ribbon laps show start day and %.
  Admin product photos: Make main and Remove always visible (they were hover-only).

- Round 2026-12-12 afternoon (live): admin Products > Order on the shop (`?tab=order`): per category, up/down and "Sort by price,
  low to high" set `Product.shopPosition` (`saveShopOrder`, core `catalog/shopOrder.ts`; storefront lists use `SHOP_ORDER`),
  an "Onwei loves" tick per product (`Product.onweiLoves`) and the pill's words (`SiteSetting.pickBadgeLabel`).
  `withShopPrices` sets `badge` on list items; `PickBadge` (web) draws it on cards and the product page photo. Computer
  product photos: fixed square previews (all photos, the shown one outlined), arrows and arrow keys, click-only zoom (no
  hover magnifier). Shopper dates use ordinals ("10th-15th Dec", core `dates/ordinalDates.ts`, `@onwei/core/dates`):
  pre-order ribbon, laps, pop-up, pre-order and delivery lines. Admin, emails and WhatsApp keep their own formats.

- Audit round 2026-12-12 evening (live, `23859ac`): a pre-order's ship date shown to shoppers is never in the past
  (`shopperShipDate`, core `dates/ordinalDates.ts`: the campaign's date while ahead, then today + 2 working days, Sundays
  skipped); applied where views are built (cart `shipsFrom`, public status, order detail, pre-order email, WhatsApp),
  while admin and the Orders board keep the campaign's own date. Sign-in code limit per IP 60 per 10 minutes (shared
  mobile IPs), 3 per number. `proxy.ts` keeps the last site mode it read: a DB blip no longer sends shoppers or API calls
  (payment confirmations) to the waitlist page; a server that never read it lets `/api/` through and sends pages to
  `/ontheway`. `/api/auth/sign-in-options` cached 30s at the edge (`/api/preorder/status` already was). Raleway not
  preloaded. robots.txt hides checkout, login, search, review, `/insider/` and `/newsletter/`; `/insiders` is in the
  sitemap. Open items from the audit are in `docs/OPEN_DECISIONS.md`.
- Offers & gifts on product pages (owner, 2026-12-14, Nykaa reference, no Figma): a row under the price
  (`ProductOffers`, web) from `listProductOffers` (core `catalog/productOffers.ts`, cached as
  `cachedListProductOffers`): the live lap's gift drawn like the bag's gift line (gift product name, lap gift text,
  Free), the campaign's Insider gift, and coupons with `Coupon.showOnProductPage` (admin coupon tick, off by default;
  migration `20261220100000_coupon_show_on_product_page`). Same rules as the bag (dates, on, uses left, scope, order
  kind); personal codes and credits never show; gifts with no stock hide; Insiders-only items show locked for everyone
  (the page is prebuilt). Saving or switching a coupon pings the storefront to revalidate. Events
  `product_offer_code_copied` (compact cards with a Copy button, no details box, owner 2026-12-14).

- Cost round (2026-12-14): each Vercel project skips its build when its app and the packages it uses didn't change
  (`ignoreCommand` turbo-ignore in `apps/web/vercel.json` and `apps/admin/vercel.json`; pin it to the installed turbo
  version). Pages with no prices or stock (legal pages, About, Contact, Insiders, `/ontheway`, journal articles) refresh
  hourly and are rebuilt on every admin ping (`CONTENT_PAGES` in `apps/web/app/api/revalidate/route.ts`); product,
  collection and home pages stay at 60s because lap prices and stock change without an admin save. Speed Insights
  removed (PostHog `web_vital` covers it).

- GST invoices (owner, 2026-12-14): admin Invoices (`/invoices`, nav under Sales) with tabs Invoices, Credit notes, Needs a
  look, HSN and GST per product, Settings. Core `packages/core/src/invoices/`: `buildInvoice` (pure, all GST maths, every
  gap falls back and is listed in `warnings`), `issueInvoice` (one transaction: yearly counter `InvoiceCounter`, frozen
  `snapshot`, audit row; `invoiceOrderId` unique so an order never gets two), `issueCreditNote` (one per processed
  refund on an invoiced order), `renderInvoicePdf` (pdf-lib Helvetica, drawn on request from the snapshot, nothing
  stored; `safe()` turns characters it can't draw into "?"). Triggers: delivered (PDF rides on the delivered email via
  `deliveredInvoiceAttachment`), paid (`afterOrderConfirmed`), staff marking delivered (status route), "Issue invoice" on
  the order page, and `sweepInvoices` in the daily review-requests cron (missing invoices, credit notes, unsent emails).
  Nothing is issued until `InvoiceSetting.enabled` and a GSTIN; automatic paths never throw. Preview (sample or a real
  order number) saves nothing and uses no number. Customers download from their order page
  (`/api/account/orders/invoice`). Permission `invoice:manage`; viewing needs `order:view`. Migration
  `20261221100000_gst_invoices`.

- Site text, Phase 1 (owner, 2026-12-14, client handover; live, 8f2bb5e): admin Website content > Site text
  (`/content/text`, `content:manage`) edits storefront words, the main menu and footer link names, order and show/hide,
  with Save draft, Preview, Publish and History (go back to any publish). Tabs: Header and menus, Footer, Homepage,
  Search and SEO, History. Approved plan and phases: `docs/SITE_TEXT_PLAN.md`; staff guide: `docs/SITE_TEXT_GUIDE.md`.
  - Spots live in core `content/siteTextSlots.ts` (`SITE_TEXT_SLOTS`: key, tab, section, label, help, original words,
    character limit, `multiline`, `tokens` such as `{amount}`, `locked` with a reason). Menus in `siteLayoutSlots.ts`
    (`SITE_LAYOUTS`, links fixed per id). DB code in `siteText.ts`; tables `SiteText`, `SiteLayout`,
    `SiteContentVersion` (migration `20261222100000_site_text`).
  - Storefront reads `getSiteContentForRequest()` / `getSiteText()` (`apps/web/lib/siteContent.ts`): cached published
    words for shoppers (hourly fallback, the Publish ping refreshes them), drafts in preview. Line breaks are `\n`,
    drawn by `TextLines`. Preview: admin signs a 10-minute link (`createPreviewToken`, `REVALIDATE_SECRET`), web
    `/api/preview` turns on Next draft mode, `PreviewBar` shows it, `/api/preview/exit` ends it. Admin needs
    `WEB_APP_URL` and `REVALIDATE_SECRET` (both already on Vercel for the revalidate ping).
  - Adding a spot: add it to `SITE_TEXT_SLOTS` with the page's words verbatim as `default`, read `text["key"]` where
    the words were, keep one DOM text node per original text run (split nodes shift anti-aliasing), and run the
    zero-change check in `docs/TEST_PLAN.md` (Site text) before pushing.
  - Words with hand-drawn art placed on them (About headline, "from the playbook", the footer marker line) are `locked`
    in admin; lines with art nearby carry a "keep about the same length" note.
  - Phases 2 to 4 (other marketing pages, section order, ~40 shopping-flow lines) are stopped: the store moves to
    Shopify after the pre-order campaign (`docs/SHOPIFY_BUILD_PLAN.md`).
  - The sitemap lists every published blog post and Shop all (same push).

- Admin Email (owner, 2026-12-14; built, not pushed, migration `20261223100000_email_campaigns`): Audience > Email
  (`/email`, `newsletter:view` to see, `newsletter:manage` to send) sends an uploaded HTML email to Insiders, customers
  and newsletter subscribers merged by lowercased address (core `email/contacts.ts`, like WhatsApp contacts). Rules in
  one place (`emailAllowed`): MARKETING only to Insiders and consented subscribers, never anyone unsubscribed anywhere
  (`EmailSuppression`, Insider or newsletter `unsubscribedAt`); SERVICE to Insiders and buyers. The HTML is cleaned
  and checked in core `email/campaignHtml.ts` (emails `cleanCampaignHtml` keeps tables and `<style>`, removes
  scripts, forms, iframes, on* attributes); images upload to Blob `email/` (JPEG, PNG, GIF) and are matched by file
  name. Merge fields `{{first_name}}`, `{{full_name}}`, `{{insider_code}}`, `{{unsubscribe_url}}`; the AI prompt
  staff copy is `EMAIL_AI_PROMPT` (core `email/campaignShared.ts`, browser import `@onwei/core/email-shared`).
  Sends go 50 per request through Resend's batch API (`createCampaignSender`), one `EmailDelivery` row per address
  claims it first. Unsubscribe links: `/email/unsubscribe` and one-click `/api/email/unsubscribe` (web, token purpose
  `email`, the id is the address in base64url).

Rules learned the hard way:

- Any new `SiteSetting` (and `StoreSetting`, categories) column must be migrated on prod before the push:
  `getSiteSetting` reads the whole row and the waitlist gate calls it on every request.
- Pop-ups opened from the header (phone menu, search box) render in a portal on `document.body`: inside the sticky header
  they sat under the sticky `PreorderBanner` (same z-40, later in the page). A backdrop closes on click, not pointerdown,
  or the tap falls through to whatever is underneath (the menu "blinked" shut and open).
- Never redirect sign-in pages (signed in or out) from `proxy.ts`: the router's prefetch of a link remembers the
  redirect, and after signing in it bounced between `/login` and `/account` on an empty screen until a refresh (live for
  a few hours on 2026-12-11). Proxy can't see prefetch headers. Show the sign-in box in place instead.
- A server `redirect()` inside a page during a client navigation leaves the page area empty for a moment (Next's
  redirect boundary renders nothing while it moves on): the screen went white with only the company line. Send common
  redirects from `proxy.ts` instead, and check any "feels off" change with a frame-by-frame recording.
- Never wrap a `w-full` child in a width-less div inside a flex row: the wrapper shrinks to fit and the child collapses
  to 0 (the Pilates promo photo vanished on phones). Put order or layout classes on the child itself.
- No `app/template.tsx` page fade: it re-mounts the whole page, header included, so every page change flashed blank.
  Animate only what arrives late (photos, pop-ups, placeholders).
- `next/link` always calls `preventDefault` on its own clicks, so a global click listener can't use `defaultPrevented`
  to tell real navigations apart: `NavigationLoader` listens in the capture phase and links that may stay put carry
  `data-no-loader`.
- Prisma validates both halves of an `upsert`, so a create that needs a field the update omits fails even when the row
  exists. Use findUnique, then create or update (see `saveSitePhoto`).
- A client component whose data the page waits on (fetched in `useEffect`) pops in late and shifts the layout. If it
  sits above the fold, pass the server's answer in as `initial` (the pre-order banner pattern).
- A "use client" module's functions can't be called from a server component (prod-only crash, fixed 813a9de). Shared
  defaults belong in a plain module.
- React error #441 in the browser is the generic "server component failed"; read the Vercel runtime logs
  (`/v1/projects/<id>/deployments/<dpl>/runtime-logs`, streams live only, token `VERCEL_TOKEN` in `.env`).

- A `div.contents` wrapper has no box (width 0): code that measures a row's children must look through it.
- Lightning CSS turns `color-mix(... currentColor ...)` into a solid `currentColor` fallback for old browsers. Put
  color-mix in a custom property (`--ui-tint`) so old browsers drop it instead of painting a solid block.
- Prettier skips `_*.ts(x)` files when given a folder; pass them by path.

Dev and testing gotchas:

- Browser tests on the storefront must close the launch pop-up first: it's a plain div (`.popup-backdrop-in`), not a
  `<dialog>`, and appears a few seconds after load, swallowing taps. Automated drags never start the browser's real
  picture drag, and emulated touch never applies `:active`, so test those on a real device.
- When the dev DB is unreachable, an additive migration can be hand-written in Prisma's format (see
  `20261217100000_order_source_and_meta`); run `prisma generate` and `prisma validate`.

- Dev has the real WhatsApp SIGN_IN_CODE template ON: asking for a phone code in dev sends a real WhatsApp, and
  approving an Insider application sends a real welcome. Never use made-up numbers in browser tests; create the
  `OtpChallenge` with a fixed code (`requestOtpChallenge(..., fixedCode)`) and call the API instead.
- The dev DB is about 0.4s per query from a laptop. Tests set `PRISMA_TRANSACTION_TIMEOUT_MS` (packages/config/vitest/base.ts,
  read in packages/database/src/client.ts); DB integration tests need minutes-long timeouts. DB tests skip without
  `DATABASE_URL`; to run one from a package: `node --env-file=../database/.env ../../node_modules/vitest/vitest.mjs run
<file> --testTimeout=180000` (the root `.env` isn't shell-sourceable).
- Restart `npm run dev` after any migration (stale Prisma client gives 500s, or `prisma.<newModel>` is undefined).
- Local admin has no `BLOB_READ_WRITE_TOKEN`, so every photo upload (products, Instagram, Site photos) fails locally with
  "No blob credentials". Test the rest by writing rows to the dev DB; real uploads are checked on prod.
- Local test data: dev waitlist entry and Insider code WEI6615 for the owner's own email; test orders ONW1001 to ONW1006.
- This Mac sometimes can't look up `*.neon.tech` (Prisma P1001 "Can't reach database server", `getaddrinfo` fails) while
  the database is fine. `apply-migrations.mjs` and `fix-live-copy.ts` ask Google DNS themselves; for `npm run dev`,
  `next build` or other scripts, preload a small `dns.lookup` override (same code as in `apply-migrations.mjs`) with
  `NODE_OPTIONS="--import=<file>.mjs"`.
- To see signed-in pages locally, sign a session with the local secret (`createSessionToken` with `SESSION_JWT_SECRET`,
  or `createStaffSessionToken` with `ADMIN_SESSION_JWT_SECRET` for admin) and set it as the `onwei_session` /
  `onwei_admin_session` cookie in the browser test. Don't print the token.
