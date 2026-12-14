# Site text plan: editable words, menus and section order (client handover)

Approved by the owner on 2026-12-14. Status per phase is at the bottom.

## Context

The project is being handed over to the client. Today admin can change photos (Site photos), products, blogs, legal
pages, FAQs, value cards, marquee lines and a few homepage settings. Everything else on the storefront is hard-coded:
nav names ([navLinks.ts](apps/web/app/_components/navLinks.ts)), footer columns and headline
([SiteFooter.tsx](apps/web/app/_components/SiteFooter.tsx)), every headline and paragraph on Home and About, popups,
the banner, and the shopping flow. The order of sections is fixed in code (for example
[page.tsx:717-746](apps/web/app/page.tsx#L717-L746)).

The client wants to edit the words, reorder sections and preview before going live. The site has real shoppers and
orders, so nothing may change for shoppers until someone publishes an edit.

Approved scope (owner, 2026-12-14): marketing pages in full, plus a small curated set (about 40 lines) of shopping-flow
headings, buttons and helper notes. Error messages, loading/status text, numbers and all logic stay locked. Emails and
WhatsApp wording are out of scope.

Key constraint found in the code: 59 hand-drawn decorations are pinned to exact words by pixel offset (for example the
circle around "move" and underlines under "intent"/"athlete", [page.tsx:403-455](apps/web/app/page.tsx#L403-L455)).
Edited words would leave art in the wrong place, so decorated words get special handling (step 1.4).

## Approach in one line

Copy the Site photos pattern exactly: a list of "text spots" in core with today's copy as the default, a table that
only holds edits, pages that read one cached lookup and fall back to the default. No saved edit = the site looks exactly
like today.

## Phase 1: engine, preview, menus, homepage

1. **Database (additive only, one migration, no `SiteSetting` columns):**
   - `SiteText { key @id, value String?, draft String?, updatedAt, updatedByStaffId }`. `value` is what shoppers see,
     `draft` is unpublished. No row = default.
   - `SiteLayout { page @id, sections Json?, draft Json?, updatedAt, updatedByStaffId }`. Used for menus now and pages
     in Phase 3.
   - `SiteContentVersion { id, createdAt, staffUserId, note, snapshot Json }`. One row per publish (all published
     text and layouts), for "Restore".
   - Migrate prod before the push (db-migrations skill; owner runs it with prod `DIRECT_URL`).

2. **Core, `packages/core/src/content/siteText.ts`** (beside `sitePhotos.ts`, same shape):
   - `SITE_TEXT_SLOTS`: `{ key, page, section, label, where, default, maxLength, multiline?, tokens?, locked? }`.
     `default` is today's literal, moved verbatim.
   - `resolveSiteText(rows, { draft })` gives a full map, defaults where nothing is saved.
   - `getSiteText({ draft })` catches DB errors and returns the defaults (same as `getSitePhotos`).
   - `validateSiteText(key, value)`: trims, enforces `maxLength`, keeps required `{tokens}`, refuses empty required
     lines. Plain error words (cms-plain-language skill).
   - `saveSiteTextDraft`, `discardSiteTextDraft`, `publishSiteContent(actor, note)` (one transaction: drafts to live,
     version snapshot, audit row), `restoreSiteContentVersion(id, actor)` (writes the snapshot back as live, new
     version row, audit row).
   - `packages/core/src/content/siteLayout.ts`: `PAGE_SECTIONS` registry (`{ id, label, movable, canHide }` per page,
     including `nav` and `footer` item lists) and `resolveLayout(page, stored)`: unknown ids dropped, missing ids put
     back at their default spot, fixed items pinned. A bad row can never drop a section.
   - Unit tests for all of the above.

3. **Storefront wiring (`apps/web`):**
   - `cachedSiteText` / `cachedSiteLayouts` in [cachedCatalog.ts](apps/web/lib/cachedCatalog.ts), same `catalog` tag
     as `cachedSitePhotos`, so the existing revalidate ping refreshes them (it already rebuilds home, collection,
     product and `CONTENT_PAGES`).
   - `apps/web/lib/siteText.ts`: `getPageText()` reads `draftMode()`. Preview reads drafts live, everyone else gets
     the cached published map.
   - Server components get the map from the page. Client components (`MobileNav`, later bag and checkout) get only the
     keys they need through a small `SiteTextProvider` in the root layout.
   - Nav and footer read their labels, order and show/hide from the layout and text maps. Links stay fixed per item:
     the client can rename, hide or reorder, but not invent URLs (no broken links).
   - Homepage: every text line becomes a slot. The literal moves into `default` and the JSX reads `text[key]`.

4. **Decorated words:** each circled or underlined word becomes its own short slot (`maxLength` about 12).
   - Where the SVG can stretch, wrap it like [HandDrawnOval.tsx](apps/web/app/_components/HandDrawnOval.tsx)
     (`preserveAspectRatio="none"`, insets in em), so the art follows the word.
   - Where it can't, the slot is `locked` and admin says "This word has hand-drawn art around it, ask your designer to
     change it."
   - With default text, the result must match today pixel for pixel.

5. **Preview:**
   - Web route `apps/web/app/api/preview/route.ts`. It checks a 10-minute HMAC token signed with the existing
     `REVALIDATE_SECRET` (already on both projects, so no new env var), calls `draftMode().enable()` and redirects to
     the page. `/api/` already passes the site-mode gate in `proxy.ts`.
   - `/api/preview/exit` turns preview off.
   - A small "Preview, not live yet. Exit" bar shows on the storefront while preview is on.
   - Admin "Preview" opens the page in a new tab, and "Phone view" opens a 390px-wide window. No iframe, which avoids
     cross-site cookie and framing problems.

6. **Admin, Website content > Site text (`/content/text`):**
   - URL tabs per page (`AdminTabLinks`): Menus, Homepage, and History.
   - Each section is an `AdminCard` with `Field`s, a character counter, "Original: ..." and "Back to original".
     Unpublished fields get a "Not live yet" badge.
   - `FormBar` with Save draft (disabled until changed, `baseline` in `useState`).
   - `PageHeader` primary action "Publish changes (N)" with `useConfirm()`; results through `useToast()`.
   - Menus tab: nav and footer items with up/down arrows (reuse the [_shopOrder.tsx](apps/admin/app/products/_shopOrder.tsx)
     pattern), show/hide and name.
   - History: past publishes, who and when, each with Restore (confirm).
   - API routes under `apps/admin/app/api/content/site-text/*`, gated by `content:manage`. Each calls
     `triggerCatalogRevalidate("catalog")` after publish or restore.

## Phase 2: rest of the marketing pages

Same mechanical pattern for About, Collection (shared header and copy), Insiders, Contact, `/ontheway`, product-page
fixed labels (section headings, not product data), pre-order ribbon and popup words, cookie bar, newsletter block, 404.
Each page becomes an admin tab. Words read from DB data (products, laps, FAQs) stay where they are edited today.

## Phase 3: section order

- Page bodies render from `resolveLayout(page)`: Homepage, About and Collection. Header, footer, hero and the pre-order
  ribbon stay fixed. The product page and checkout are not reorderable.
- Before marking a section movable, check it for art that hangs into the next section or colours that rely on a
  neighbour. Fix the art (move it inside its own section) or mark the section fixed, with a plain reason in admin.
- Admin: a "Layout" card on each page tab with up/down and show/hide, previewed and published with the text.

## Phase 4: curated shopping-flow lines (about 40)

- Headings, button labels and helper notes in the bag, sign-in, checkout, success/failed pages and My Account. For
  example "Continue to checkout", "Sign in to check out", "We'll send a one-time code. Your bag stays as it is.",
  "Pay for your pre-order".
- Locked: [lib/messages/commerce.ts](apps/web/lib/messages/commerce.ts) error and reason lines, loading/status text,
  amounts, delivery promises, the code length. Lines with numbers use `{tokens}` that the validator keeps.
- Delivered to client components through `SiteTextProvider`. Checkout's logic is untouched; only literals are swapped.

## Safety for a live shop

- Every phase ships alone, at a quiet hour, after its prod migration. Vercel instant rollback is the fallback.
- **Zero-change check:** before Phase 1, capture `npm run test:e2e` screenshots (12 widths, dev DB in LIVE mode) as the
  baseline. After each phase, with no edits saved, compare against the baseline. Any visible difference blocks the push.
- If a text lookup fails, defaults show. A bad layout row can't hide a section.
- Shoppers never see drafts (draft mode only via signed preview token).
- After each push, check Home, one collection, one product and checkout on prod (prebuilt pages).

## Tests

- Core unit: resolver defaults, validation (length, tokens, empty), layout resolver (unknown/missing/pinned ids),
  publish and restore snapshots.
- Admin API integration (happy path + refused): save draft, publish, restore, no permission, too-long text.
- Web: preview route refuses a bad or expired token; page render test that defaults equal today's copy.
- e2e screenshot comparison above.

## Docs

Update `CLAUDE.md` (Current phase + "how to add a text spot"), `docs/DATABASE_SCHEMA.md`, `docs/TEST_PLAN.md`,
`docs/OPEN_DECISIONS.md`. Write a one-page client guide "Changing words and sections on the site".

## Not in this plan (separate yes needed)

Error monitoring (Sentry or log drain), account and billing transfers, secret rotation, staff account clean-up, and
the other handover checks listed in chat. Adding brand-new sections or new links/pages from admin. Email and WhatsApp
wording.

## Size

Phase 1 about 5 to 6 days, Phase 2 about 4 to 5, Phase 3 about 3 to 4, Phase 4 about 2 to 3.

## Status

| Phase                                               | State                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------ |
| 1. Engine, preview, menus, header, footer, homepage | Live (pushed 8f2bb5e, 2026-12-14). Prod migrated, live site checked.     |
| 2. Other marketing pages                            | Stopped: the store moves to Shopify after pre-orders (owner, 2026-12-14) |
| 3. Section order                                    | Stopped (same reason)                                                    |
| 4. Shopping-flow lines                              | Stopped (same reason)                                                    |

Notes from building Phase 1:

- Words split across two DOM text nodes render with slightly different anti-aliasing, so each original text run stays
  one node (template strings, not `{a}{" "}`).
- The Instagram note is one spot shared by every page with the Instagram row.
- The homepage SEO title is editable but still reads "Home" (the "| Onwei" template issue in `docs/OPEN_DECISIONS.md`
  is unchanged).

## Parked here (2026-12-14): where we stopped and how to pick it up

**State (updated 2026-12-14).** Phase 1 is live: pushed in 8f2bb5e with the blog posts added to the sitemap, prod
migrated by the owner, both Vercel builds ready, live site checked (pages load, words unchanged, sitemap lists the
blog posts and Shop all, preview route refuses bad links, no table errors in the build log).

**Parked (owner, 2026-12-14).** Nothing more is planned on Site text for now. Phase 1 stays live and staff can use it.
Pick up from the steps below only if the owner asks.

**Next steps, in order (parked).**

1. Owner signs in to admin.onwei.in > Website content > Site text, publishes one small change, checks it on the site
   with Preview and live, then puts it back (History > Go back to this). This is the only part not yet tried on prod.
2. Phases 2 to 4 are stopped: the store moves to Shopify after the pre-order campaign (`docs/SHOPIFY_BUILD_PLAN.md`).
   Build them only if that decision changes.

**Open decisions raised in this round** (all in `docs/OPEN_DECISIONS.md`):

- Every page with the header refreshes every 30s (the header's `cachedPreorderStatus`), so the 2026-12-14 cost round's
  hourly content pages are not in effect. Needs a choice about how fresh the pre-order ribbon must be.
- Error monitoring (Sentry or a log drain): needs a yes.
- Handover checklist: account and billing transfers, 2FA, secret rotation, staff account clean-up, 11 Jan 2027 lap end,
  support arrangement.

**How to run things locally (learned this round).**

- If `*.neon.tech` won't resolve (Prisma P1001), start dev with a Node DNS preload that asks Google DNS (same code as
  `packages/database/scripts/apply-migrations.mjs`): `NODE_OPTIONS="--import=<preload>.mjs" npm run dev`. Prisma's
  migrate CLI ignores it: diff against the committed schema (`prisma migrate diff --from-schema <old> --to-schema
prisma/schema.prisma --script`) and apply with `apply-migrations.mjs --apply`.
- Local admin has no `WEB_APP_URL` or `REVALIDATE_SECRET`, so Preview answers "isn't set up". For a local preview test
  pass throwaway values to both apps: `WEB_APP_URL=http://localhost:3000 REVALIDATE_SECRET=<any> npx turbo run dev
--env-mode=loose` (turbo's strict mode drops unlisted env vars).
- `next dev` rewrites `apps/*/AGENTS.md` with long dashes. Put the committed wording back before committing.
- Zero-change check: with Playwright's Chromium, load each storefront page at 390 and 1440 wide with animations off
  and the launch pop-up hidden, scroll through it, save `document.body.innerText` plus the link list and a full-page
  screenshot; do it on the old code and the new code with nothing saved, diff the text exactly and the screenshots
  pixel by pixel. The launch pop-up's "Pre-order now" link can appear or not between runs (timing), ignore it.
