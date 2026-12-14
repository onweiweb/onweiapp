# Architecture

## Why a monorepo, and why this split

The storefront and the CMS have different audiences, different design
languages, and different release risk (a storefront bug is customer-facing and
urgent; a CMS bug is usually not). Splitting them into two Next.js apps keeps
that boundary real in the code, not just in convention. A Turborepo monorepo
keeps them from drifting apart on shared logic: pricing, the discount engine,
inventory rules, and the order state machine live once, in `packages/core`,
and both apps import it. Turborepo also caches and parallelizes `build`,
`test`, and `lint` across every package, so the "run tests before build" rule
in the root `CLAUDE.md` stays fast as the project grows.

```
apps/web        apps/admin
     \              /
      \            /
     packages/core        <- pricing, discounts, inventory rules, order state machine
     packages/auth        <- OTP + RBAC
     packages/database    <- Prisma schema + client (the only place that talks to Postgres)
     packages/ui          <- headless primitives (no visual theme)
     packages/emails       <- transactional email templates
```

Only `packages/database` talks to Postgres directly. Everything else, both
apps included, goes through it or through `packages/core`, so a schema
change has one place to ripple out from instead of two apps independently
querying the database.

## Request flow (storefront checkout, as an example)

1. `apps/web` collects the cart + shipping address client-side.
2. On "place order," an API route in `apps/web` calls into `packages/core`'s
   checkout function with the cart, the customer's verified phone/email, and
   any coupon code.
3. `packages/core` re-prices everything server-side (never trusts a client-sent
   total), applies the discount engine, checks inventory, and returns a
   priced order or a list of problems (out of stock, coupon expired, etc.).
4. If priced successfully, the route creates the `Order` + `OrderItem` rows
   (via `packages/database`), decrements reserved inventory, and hands off to
   the payment provider.
5. A payment webhook (also in `apps/web`'s API routes) confirms payment and
   flips the order to `CONFIRMED`, writing an `OrderStatusHistory` row, this
   is what powers order tracking.

## Integrations are abstracted behind an interface

Payment gateway, SMS/email OTP delivery, and product search are all things
this project doesn't have a final vendor for yet (see `OPEN_DECISIONS.md`),
and even once chosen, vendors get switched. Each integration point is a small
interface in `packages/core` (e.g. `PaymentProvider`, `OtpSender`,
`ProductSearchIndex`) with one adapter implementation per vendor. Business
logic calls the interface, never the vendor SDK directly. Swapping Razorpay
for Stripe, or MSG91 for Twilio, means writing one new adapter file, it
doesn't touch checkout, signup, or anything else that depends on the
interface.

## Shared building blocks (keep using these, do not re-copy)

- **Rate limits**: `packages/core/src/rateLimit/lazyLimiter.ts` (`createLazyLimiter`). One Upstash
  sliding-window limiter per use case; no Redis env vars means "allowed" plus a console warning.
- **Admin list paging**: `apps/admin/app/_lib/pagination.ts` (`parsePage`, `pageWindow`, `trimPage`) and
  `AdminPager`. Fetch `pageSize + 1` rows, trim, show Previous/Next. Always add an `id` tiebreaker to
  `orderBy` so pages are stable.
- **Status changes**: state-machine moves go through a transaction that does a compare-and-set on the
  old status and writes history and audit rows together (`updateOrderStatus`). Copy that shape for
  any future state machine (shipment, payment, invoice).

- **Request bodies**: `parseJsonBody` and `getClientIp` in `packages/core/src/http/`. Both apps validate
  bodies with zod through it. Admin wraps it in `defineAdminRoute` (session, permission, body, params in one
  place); the storefront calls it directly and answers with `{ ok: false, reason }`.
- **Rate limits fail closed in production** for staff login and OTP (`failClosedInProduction`). Waitlist and
  newsletter stay open without Redis. `RATE_LIMIT_ALLOW_UNCONFIGURED=true` is the explicit override.

## GST invoices (built 2026-12-14)

`packages/core/src/invoices/`: `buildInvoice` / `buildCreditNote` are pure (all GST maths, fallbacks listed as
warnings); `issueInvoice` / `issueCreditNote` save a frozen snapshot with the next yearly number in one transaction;
`renderInvoicePdf` (pdf-lib) draws the PDF on request from the snapshot. Triggers call `autoIssueInvoice` and never
throw: the delivered email (PDF attached), payment confirmed, staff marking delivered, and `sweepInvoices` in the daily
cron as the safety net. Admin `/invoices`, customer download at `/api/account/orders/invoice`.

## Site text, menus and preview (built 2026-12-14, Phase 1)

Same pattern as Site photos. `packages/core/src/content/siteTextSlots.ts` lists every editable line with today's words
as its default; `siteLayoutSlots.ts` lists the menus (and later page sections) that can be reordered or hidden. Both
are pure, so browser code can import them (`@onwei/core/site-text`, `@onwei/core/site-layout`). `siteText.ts` reads
and writes the tables (draft, publish, discard, restore). The storefront reads everything once per request through
`apps/web/lib/siteContent.ts` (`getSiteContentForRequest`): shoppers get the cached published words ("catalog" tag,
refreshed by the admin ping on Publish), staff in preview get drafts. Preview is Next draft mode, switched on only by
`/api/preview` with a 10-minute link signed by admin with the shared `REVALIDATE_SECRET`; `PreviewBar` (root layout)
shows it is on. If the tables can't be read, the words in code show.

## Planned, not built (no decisions yet)

CRM. When it is scoped, the intended shape is an interface plus one adapter per vendor in `packages/core`, idempotent
webhook intake, and an outbox of domain events (`order.confirmed`, `order.shipped`) consumed by each integration. Do not
build it without an approved plan.

## RBAC and the two kinds of "user"

Customers and CMS staff are modeled as separate tables (`Customer`,
`StaffUser`) rather than one `User` table with a role flag. They have
different auth flows (OTP-only for customers; email + password, with room for
MFA later, for staff) and different threat models, a leaked customer session
should never be able to touch the admin surface, and keeping them structurally
separate makes that a property of the schema, not just of the code. RBAC
(`Role`, `Permission`, `StaffUserRole`) only applies to `StaffUser`. The
super-admin is bootstrapped from the `SUPERADMIN_EMAIL` environment variable
on first run, that account gets every permission automatically, and after
that, role management happens inside the CMS like any other admin.

## Analytics, read path stays off the OLTP hot path

Order-value, drop-off, and return-rate metrics (an admin requirement) are
cheap at low volume but get expensive as order volume grows if they're
computed with live aggregation queries against the same Postgres instance
that's serving checkout traffic. The plan is a small set of summary tables
(e.g. `daily_sales_summary`) refreshed on a schedule, which the admin
dashboard reads from instead of aggregating `Order`/`OrderItem` directly.
Funnel events (`product_viewed`, `added_to_cart`, `checkout_started`) are
sent to PostHog (decided and shipped 2026-10-07, see `docs/SECURITY_AND_DPDP.md`),
not to an `AnalyticsEvent` table. Visitor and engagement metrics are read back
over PostHog's query API by `packages/core/src/analytics` and shown on the
admin `/analytics` page, behind a short shared cache. Events are declared in one
typed registry (`apps/web/lib/analytics/events.ts`). Order and revenue metrics
are still planned as summary tables in our own DB, not PostHog.
