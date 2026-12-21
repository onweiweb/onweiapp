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

## Standing conventions

- No em dash (long dash) anywhere: code, comments, UI copy, docs, seed data. Use a comma, period, or two sentences.
- Rate limits use `createLazyLimiter` (`packages/core/src/rateLimit/lazyLimiter.ts`), not a fresh Upstash setup.
- Admin lists page with `apps/admin/app/_lib/pagination.ts` plus `AdminPager`, never a bare `take: N`.
- Every admin list has filters (owner, 2026-12-09): `AdminFilterBar` with `FilterSearch` / `FilterSelect` / `FilterDates`
  (kit), values in the link, read with `filterText` / `filterOneOf` / `filterDate` / `istDayRange` (core
  `admin/listFilters.ts`), filtering done in the database, and the pager gets the same params. A CSV export exports only
  the filtered rows (same filter reader as the page, see `insiders/_memberFilters.ts`).
- State changes (orders, and later shipments, payments, invoices) use a transaction with a compare-and-set
  on the old status, and write history and audit rows in the same transaction.
- CRM is not built. Do not start it or add schema for it without an approved plan.

## Databases and migrations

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

## Dev DB is free to change, prod is in pre-order mode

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

## Admin conventions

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
- The admin has no Figma, dropdown chevron and pointer cursor are global CSS in `apps/admin/app/globals.css`.

## Responsive system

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

## Analytics and ads (details in `docs/FEATURES.md`)

- PostHog events are typed in `apps/web/lib/analytics/events.ts` first. Never send anything a visitor typed.
- HogQL queries go on ONE line (`runHogql` collapses whitespace; multi-line copies dropped rows). Use
  `properties.visit_id`, not `$session_id` (cookieless).
- Admin report sections: key a wrapper `<div>` around all `<Suspense>` sections, never each `<Suspense>` (old and new
  numbers showed side by side).
- Meta: every server event goes through `sendMetaEvent` (core `analytics/metaEvents.ts`), which logs it and never sends
  an event twice. A browser event that has a server copy shares its event id. Never set `META_TEST_EVENT_CODE` on
  Vercel (it turns every real event into a test event); staff use admin Test mode instead.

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
- Hosting: Vercel Pro; Postgres on Neon (Launch plan; prod in Singapore, dev in US East); Vercel Blob for uploads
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
- `npm run build`, builds both apps (turbo runs tests and typecheck first)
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

- `docs/FEATURES.md`, how each built feature works and where its code lives, by area. Read the matching section first.
- `docs/RELEASE_NOTES.md`, what changed and what is live, newest first, in plain words. Add an entry with every release.
- `docs/OPEN_DECISIONS.md`, the one list of open items (owner set-up, outside services, decisions, design gaps).
- `docs/COMMERCE_BUILD_PLAN.md`, the approved commerce build (Insider codes, coupons, sign-in, cart, checkout, returns,
  Razorpay, pre-orders, iThink in section 19, GST invoices in section 21), with coupon safety rules and UX standards.
  Read it before any of that work.
- `docs/SHOPIFY_BUILD_PLAN.md`, the plan to move normal orders to Shopify after the pre-order campaign.
- `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/TEST_PLAN.md`, `docs/SECURITY_AND_DPDP.md`.
- `docs/SITE_TEXT_PLAN.md` and `docs/SITE_TEXT_GUIDE.md` (Site text), `docs/FIGMA_AUDIT.md`,
  `docs/WHATSAPP_ORDER_TEMPLATES.md` (template drafts for Gupshup).

## Current state (2026-12-21)

- Prod is in PREORDERS mode since 2026-12-10: the storefront is public and takes real pre-orders, so every push reaches
  shoppers. Flipping to LIVE is the owner's call. Normal orders move to Shopify after the campaign.
- Prod and dev are migrated to `20261225100000_part_payment_cod`.
- Everything in `docs/FEATURES.md` is live. Open items live only in `docs/OPEN_DECISIONS.md`; keep it current instead of
  adding pending lists here.

## Rules learned the hard way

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

- Never delay the Meta pixel script (2026-12-18): loading `fbevents.js` 3s after the page dropped landing page views
  against link clicks in Ads Manager within a day (LPV only counts once the script has sent the PageView). Speed work
  must not move it; it stays in `<head>` and starts at once.
- Pay buttons, not a choice to tick (owner, 2026-12-16): the bag and checkout share `PayWays` (one button per way to
  pay: online, part payment, cash on delivery) and `placeAndPay` (order, Razorpay, Meta and PostHog events). Change
  payment UI there, never in one place only.
- Sign-in is one server trip (2026-12-18): the code check's reply carries the account and the bag (`sessionBodyFor`,
  `getCartView`) and `SignInPanel` applies them (`applySignIn`) and holds a "Signing you in..." cover until the page is
  ready. Callers' `onDone` must not fetch the bag or session again.
- A test file may already exist: add to it, never write over it (`speed.test.ts` was overwritten once and restored).
  Never pass `--env-file=.env.local` of an app to a test run (real Resend, Meta and WhatsApp keys).
- Phone speed (2026-12-16): until a page's scripts arrive, a tap reloads the whole page, so the first download decides
  how "frozen" phones feel. Never import `posthog-js` (or any big library) at the top of a shared module, React preloads
  the first 10 non-lazy `<img>` ahead of the scripts (so `ScaledImage` sends `loading="eager"` at low priority), and only
  a page's top photo gets `priority`. Check with `npm run speed:phone`.
- A `div.contents` wrapper has no box (width 0): code that measures a row's children must look through it.
- Lightning CSS turns `color-mix(... currentColor ...)` into a solid `currentColor` fallback for old browsers. Put
  color-mix in a custom property (`--ui-tint`) so old browsers drop it instead of painting a solid block.
- Prettier skips `_*.ts(x)` files when given a folder; pass them by path.

## Dev and testing gotchas

- Browser tests on the storefront must close the launch pop-up first: it's a plain div (`.popup-backdrop-in`), not a
  `<dialog>`, and appears a few seconds after load, swallowing taps. Automated drags never start the browser's real
  picture drag, and emulated touch never applies `:active`, so test those on a real device.
- When Prisma can't reach the dev DB, an additive migration can be hand-written in Prisma's format (see
  `20261224100000_meta_tracking`), applied with `apply-migrations.mjs`; run `prisma generate` and `prisma validate`.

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
- Local test data: dev waitlist entry and Insider code WEI6615 for the owner's own email; test orders ONW1001 to ONW1007.
- `apps/web/.env.local` holds the REAL Meta token: browser tests block `facebook.net` and strip `metaEventId` from
  requests, or test events land in the marketing team's data. Close pop-ups with their Close button; deleting
  React-owned nodes in a test causes fake `removeChild` errors.
- The pre-push hook runs every test; a webhook test can time out at 5s when the machine is busy. Rerun it alone before
  treating it as a failure, and never push with `--no-verify`.
- This Mac sometimes can't look up `*.neon.tech` (Prisma P1001 "Can't reach database server", `getaddrinfo` fails) while
  the database is fine. `apply-migrations.mjs` and `fix-live-copy.ts` ask Google DNS themselves; for `npm run dev`,
  `next build` or other scripts, preload a small `dns.lookup` override (same code as in `apply-migrations.mjs`) with
  `NODE_OPTIONS="--import=<file>.mjs"`.
- To see signed-in pages locally, sign a session with the local secret (`createSessionToken` with `SESSION_JWT_SECRET`,
  or `createStaffSessionToken` with `ADMIN_SESSION_JWT_SECRET` for admin) and set it as the `onwei_session` /
  `onwei_admin_session` cookie in the browser test. Don't print the token.
