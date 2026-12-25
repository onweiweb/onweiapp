# Release notes

What changed on the Onwei site and admin, newest first, in plain words. For the owner, the Onwei team and whoever
works on the code next. Technical detail lives in `CLAUDE.md` (Current phase) and the docs it links to; every open item
is in `docs/OPEN_DECISIONS.md`.

How to add an entry: date, one line on what it is, then what changes for shoppers, for staff, and anything someone
must do before or after it goes live. Say "not live yet" until it is pushed and checked on www.onwei.in.

---

## 2026-12-25: WhatsApp "View order" buttons fixed

**For shoppers:** the "View Order Details" button in the pre-order WhatsApp opened "Page not found". Admin had the whole
order link in the button's blank, and the template's link already starts with `onwei.in/account/orders/`, so the
address was doubled. Those links now go straight to the order, including in messages already sent. Any other wrong value
after `/account/orders/` goes to My Account, which lists their orders.

**For staff:** on WhatsApp > Automatic messages and New message, the end of a button link only offers values that fit
that button's link in Gupshup: the order number for a View or Track order button, the address code for the address form
button. A wrong value shows a note saying why, and Save or Send stays off until it's fixed. Saving checks it again.

**Before or after:** in admin, set "End of the button link" to "Order number" on Pre-order confirmed and Refund sent,
and on Shipped, Out for delivery and Delivered before switching those on.

## 2026-12-24: Cart has one Checkout button, payment picked at checkout

**For shoppers:** the cart's pay buttons are replaced by one Checkout button, with a small line under it for the cash
way that's on for the bag ("Cash on delivery available", or "Partial COD: ₹199 now, rest on delivery" when only part payment
is on). The way to pay is picked once, at checkout. Signed out, Checkout asks for the OTP in the cart, then opens
checkout (an Insider first sees "Yay! Your Insider perks are added 🥳"). The cart no longer shows the delivery address.
At checkout the pay buttons are always in full colour; tapping one with something missing goes to that field and says
what's needed (for example "Enter your email."). On phones the "Pay ₹199 now, rest on delivery: ..." note at the end of
checkout is gone, and so are the notes under the pay buttons on computers; only the Terms line stays. The cart says
"Partial COD: ₹199 now, rest on delivery" and the checkout button "Partial COD, ₹199 now". The order summary shows the
split once ("With Partial COD: Pay now ₹199, On delivery (cash or UPI) ₹X"). The ship date shows only under the
heading, not again in the summary.

## 2026-12-24: No Insider prompts on product, cart and checkout; one contact and address box

**For shoppers:** the product page shows today's price, MRP and % off only (no Insider price or "Be an Insider").
The cart and checkout no longer show the "Insider? Log in to grab your Insider discount." box, signed in or not;
tapping Pay already asks to sign in, and an Insider's discount applies on its own. A signed-in Insider still sees their
code ticked (or why it isn't used on this order). Checkout has one "Contact & details" box (email, sign out, address,
Add a new address), no WhatsApp offers tick, and a line under the heading: "Pre-orders start shipping after 14th
January." (from the campaign's expected ship date in admin; no line when it's empty). The Insiders pop-up now reads
"Insiders get VIP perks and fun surprises from us." Signing in from the cart: an Insider sees
"Yay! Your Insider perks are added 🥳" above Pay; anyone else gets no "Cart updated" pill. Item prices in the cart and
checkout show to the rupee (an order discount split across items had shown paise, like ₹6,379.34; totals unchanged).

**Before it goes live:** check the active pre-order campaign in admin has its expected ship date set to 14 January.

## 2026-12-23: Shorter checkout on phones, easier address entry, application answers in admin

**For shoppers:** on phones checkout has a one-line heading (no steps bar), a smaller contact card, a one-line
WhatsApp tick, and the pay notes and Terms line at the end of the page, so the pinned pay panel is just the buttons.
Pay buttons sit side by side (way to pay in small type, amount under it); with part payment on, online takes the full
first row. The address form follows the usual order: flat and building, area, then pincode, city and state together
(one row on desktop), then name and mobile. A full pincode fills city and state, which stay editable; the only message
is "We don't deliver to this pincode yet." Fields are checked as they're left, and the pay button saves a new address
and pays in one tap.

**For staff:** Insiders > Members has an Application column: View answers opens what the person said when they applied
(activity, why they joined, session, gear idea, approval date). People who joined without applying say so. The Members
CSV export now has these answers too. The Applications tab uses the standard filter bar and shows the date each
application was approved or rejected.

## 2026-12-23: Tidier pinned address in the cart

**For shoppers:** "Delivering to" and Change share one row with a thin full-width line under them, above the address.

## 2026-12-23: Shorter, standard wording in sign-in, cart and checkout

**For shoppers:** sign-in uses the usual terms (Get OTP, Enter OTP, Verify, Resend OTP) with one plain label,
"Please enter email, mobile number or Insider ID", and no extra sentence above it. Errors and notes in the cart and
checkout are one short line each ("Incorrect OTP. Try again.", "Your total has changed. Review it, then pay.",
"Cart updated", "Insider? Log in to grab your Insider discount."). A thin line now sits under the pinned
address in the cart. The Insiders pop-up uses the same OTP wording. Consent, refund and GST lines are unchanged.

## 2026-12-23: Full address by the pay button, "Bag updated" pill

**For shoppers:** the bag pins the full delivery address (name, street, city and PIN) right above the pay buttons,
with Change; a long street is cut at two lines. When signing in changes the bag, a small "Bag updated" pill shows
instead of a message. The cookie line now reads "Cookies help us improve your experience and ads."

## 2026-12-23: Smaller cookie line, smoother sign-in

**For shoppers:**

- The cookie choice is one short line on phones ("Cookies help us improve your visit and our ads", Decline, Accept)
  and a small card in the bottom-left corner on computers. It stays out of the way while the bag or a pop-up is open
  and on checkout, and the product page's pinned buttons sit above it instead of under it. Ads tracking is still on
  unless they tap Decline.
- Sign-in moves gently: the sign-in box eases in over the bag's pay buttons, the code step slides in, "Sending" pulses,
  a thin line runs along the code box while it's checked, a wrong code shakes the box and clears it, and a tick shows
  "Signed in". Nothing moves for people whose phone asks for less motion.

## 2026-12-23: Pay from the bag without leaving it

**For shoppers:** signed out, a pay button in the bag now asks for the one-time code right there, with no checkout
page first (the Insider log-in box steps aside meanwhile). The code is checked as soon as the 6th digit is in (no
Sign in tap). Then, with a saved address, the payment opens for the way they tapped; without one, checkout opens with
only the address left and that way picked. If signing in changed the bag (saved items, the Insider price), the bag
says so and they tap pay once more. Signing in on the checkout page no longer pops the bag open again.

## 2026-12-23: One price style everywhere (not live yet)

**For shoppers:** every price with something off now reads the same way: today's price, the MRP struck through, then
the % off. That covers the comparison table's Price row (it read "₹3,633 (MRP ₹4,275)"), product cards, the bag's
lines and "You'll also love", the checkout summary (it showed the price before offers), and the size picker that opens
from a card. Order receipts and account pages keep the invoice layout (price times quantity, offers as their own lines).

## 2026-12-23: Same price everywhere (not live yet)

**For shoppers:** the "Pick what fits you" comparison table (collection and product pages) showed the MRP while the
cards showed the pre-order price. It now shows today's price with the MRP struck through and the % off, like the cards.
The size picker that opens from a card's add button, and the price Google reads from product pages, now use today's
price too. Cards, product pages, comparison tables, the size picker and the bag are checked by one test to agree.

## 2026-12-23: Client feedback of 22 Dec: pre-order box, simpler pop-up, pinned buttons, Insiders pop-up, closer search (not live yet)

**For shoppers:**

- The header's thin strip and the menu stay pinned together at the top. The navy pre-order banner is gone everywhere.
- Product pages: a purple "Pre-orders live" box under the price with the offer and when it changes. The Insider price
  line ends in "Be an Insider" (on its own line on phones), or "Yours" for a signed-in Insider. "Pay in full today,
  ships with its gifts" is gone.
- Product cards: the old price and % off sit on their own line, so long names have more room.
- The launch pop-up is the client's simpler design (Wei Box photo). Its words fill in from the pre-order laps.
- Phones: Add to cart and Pre-order now pin to the bottom of the product page while the real buttons are off screen.
- The bag pins only the pay buttons (and a one-line "Delivering to"); codes, totals and the Insider box come after
  "You'll also love".
- "Become an Insider" opens over the page: enter an Insider's number, or fill in the form, on one screen. The Insiders
  page still works for shared links.
- Search finds close matches when nothing matches exactly ("popti", "pop ti" and "Pop-Ti" are the same; small typos
  are forgiven) and says "Closest match".
- New FAQs page (`/faqs`) with every general FAQ. "View all" in a product page's FAQs goes there (it used to land on the
  top of the homepage). It's in the sitemap and in the footer's About column.

**For staff:** the footer's new FAQs link can be renamed, moved or hidden in admin Site text like the others. The
"Pre-order pop-up photo" is gone from admin Site photos (the pop-up uses the client's fixed photo).
The 22 Dec green "Become an Insider" button below the price is replaced by the "Be an Insider" link above.

**Before it goes live:** nothing to migrate.

## 2026-12-22: "Become an Insider" under the Insider price (not live yet)

**For shoppers:** product pages show a green "Become an Insider" button under the Insider price, opening the Insiders
page (shoppers didn't know how to join, and few look in the top menu). Signed-in Insiders see "You get the Insider
price" instead. "Inclusive of all taxes" stays.

**For the marketing team:** taps are counted in PostHog as `insider_join_clicked`.

## 2026-12-21: "Paid" no longer counts a reopened thank-you page (not live yet)

**For staff (admin Visitors, Shop funnel):** a customer reopening their thank-you page days later counted as another
"Paid", so the funnel showed more paid visits than the Orders page. The page now reports a sale only within an hour of
payment and once per device, and an order counts only in the visit that first paid it. Earlier numbers stay as they
were. Orders, revenue and Sales by source were always right (they read the real orders).

**For the marketing team:** the same reopened page also sent Meta's browser Purchase again. That stops too. Purchases our
server sends are unchanged.

## 2026-12-18: Faster sign-in, order source in admin, Meta pixel back to loading at once (not live yet)

**For shoppers:** after the code is entered, the box says "Signing you in..." with the top bar, and taps elsewhere are
held off until the page is ready. Signing in needs one trip to the server instead of three in a row.

**For staff (admin Orders):** each order shows where the purchase came from (Instagram, Facebook, Google, WhatsApp,
direct, or the site that sent them) with the campaign, a Source filter, and "Where they came from" on the order page.

**For the marketing team:** Meta's pixel loads at once again. Delaying it 3 seconds (2026-12-17) dropped landing page
views against link clicks in Ads Manager. PostHog gets `sign_in_finished` with how long sign-in took.

## 2026-12-17: Quieter page changes, Meta pixel loads later, better slow-tap reports (not live yet)

**For shoppers:** a tap that takes a moment shows only the thin bar at the top (the squiggle over the page is gone).
Taps in the first seconds after a page opens wait less: Meta's 940KB pixel script now arrives about 3 seconds after the
page loads instead of at once (lab, slowed Pixel 7: early taps up to 1.9s with it, about 0.9s without).

**For the marketing team:** every Meta event is still queued from the first moment and sent when the script arrives, so
visitors who stay are counted as before. Visitors who leave within about the first 3 seconds after the page loads may
not reach Meta's browser pixel (server events are unchanged). Watch "landing page views" against link clicks.

**For the team:** slow page change reports in PostHog (`slow_navigation`) now say whether the time went to waiting for
the page's data (`data_ms`, `prefetched`) or to a busy phone (`busy_ms`).

## 2026-12-16: Pay from the bag, quicker Insider sign-in, account page layout (not live yet)

**For shoppers:** the bag shows one button per way to pay ("Pay ₹2,232", "Pay ₹199 now, rest on delivery",
"Cash on delivery"). Signed in with a saved address, a tap pays straight from the bag; otherwise it opens checkout with
that way already picked. An unpaid part payment order can also be paid in full online. Typing a number or Insider ID in
the bag's Insider box and tapping Log in sends the code at once. My Account shows orders first, with the Insider card and
invites on the right (below on phones).

**For the marketing team:** Meta and PostHog get the same events from the bag as from checkout (InitiateCheckout,
AddPaymentInfo, Purchase), with the payment way (online, cod, part_cod).

## 2026-12-16: Part payment orders tell iThink the advance (not live yet)

iThink asked for the advance to go in the booking. Part payment parcels now send `advance_amount` (paid online) next to
`cod_amount` (the balance the courier collects), so iThink's label and payout figures show the split. Prepaid and full
cash on delivery parcels are unchanged. iThink pays COD money on the first Friday after delivery + 7 days: press
"Update from iThink" on COD money once a week.

## 2026-12-16: Part payment (pay a small advance now, the rest on delivery) (pushed, off until switched on)

A shopper asked to pay part online and the rest in cash. Both cash options can now be switched on for normal orders
and for pre-orders separately.

**For shoppers:** when switched on, checkout shows "Pay ₹199 now, rest on delivery". They pay the advance through
Razorpay to confirm the order, and the courier collects the rest in cash or UPI. The order summary, success page,
emails and My Orders show "Pay now" and "Pay on delivery". Cancelling before it ships refunds the advance in full.
Cash on delivery and part payment can now be offered on pre-orders too.

**For staff (admin):** COD money > "Paying in cash": switches for full cash on delivery and part payment, each for
normal orders and pre-orders; the advance amount; the part payment fee; one set of order limits for both. Orders show
"Part paid, cash due", have a "Part payment only" filter, and the order page shows the advance and the cash at the
door. "Cash collected" and the COD money payout check use the amount after the advance. A parcel refused and coming
back is flagged with "refund the advance": refund it from the order page. Returns refund the advance through Razorpay
and the rest by UPI. WhatsApp templates can use "Cash to pay on delivery".

**Before it goes live:** run migration `20261225100000_part_payment_cod` on prod before the push (shop settings are read
on every cart view). Everything is off after the push; switch it on in COD money. Update the legal pages with
`packages/core/scripts/update-part-payment-legal.ts` (dry run, then `--apply`; changes only the 3 sentences). Send iThink the questions in `docs/PARTIAL_COD_PLAN.md` section 5.

## 2026-12-16: Faster pages on phones, cookie choice counts (not live yet)

Shoppers kept reporting that taps on phones froze for seconds. The cause: a phone needed about 6 seconds to download and
start each page, and any tap before that reloaded the whole page, so it froze again.

**For shoppers:** pages answer taps sooner. On a mid-range Android phone with a weak 4G signal, the homepage went from
6.1s to 3.9s; on normal 4G from 2.6s to 1.7s. Analytics now loads after the page, the photo zoom loads when a photo is
opened, photos in sideways rows no longer jump ahead of the page itself, and the homepage loads the Pilates banner (the
one on top) first instead of the Pickleball one.

**For staff (admin, Visitors):** the Visitors box shows how many visits tapped Okay or Decline on the cookie bar, and
"How people use the site" shows "Page ready on phones" (the typical wait before taps work). Both start counting from
this release.

**For the team:** check "Page ready on phones" after a few days. Point Meta ads at `https://www.onwei.in/...`.

## 2026-12-16: Meta ads tracking page, product catalog for Meta, WhatsApp "Finish your order" (live, a3d6813)

**For the marketing team:**

- Admin, Audience, **Meta ads tracking**: how many of each shopper step our server sent Meta today and this week, what
  Meta refused and why, and how many sends carried an email or phone. Sends that fail because Meta is down are sent
  again automatically for up to six days.
- **Test mode**: paste the test code from Meta Events Manager, then open www.onwei.in/?meta_test=on on your own phone.
  Only your browser's steps go to Meta's Test events; real shoppers are never affected.
- **Domain verification**: paste Meta's code (or the whole meta tag), save, then press Verify in Meta.
- **Product catalog**: the page shows the link (www.onwei.in/feeds/meta-catalog.csv) to add in Commerce Manager as an
  hourly scheduled feed. It unlocks catalog ads, "you looked at this" retargeting and Instagram shopping tags. Prices and
  stock follow the shop; products without a real photo are left out and named on the page.

**For staff:** an unpaid online checkout's order page has **Remind on WhatsApp**: it sends "Finish your order" with a
link to checkout (the items are still in the shopper's bag). Only to Insiders and shoppers who agreed to WhatsApp
offers, once a day per shopper. The template is drafted in `docs/WHATSAPP_ORDER_TEMPLATES.md` (submit as Marketing in
Gupshup), then pick it and switch it on in WhatsApp, Automatic messages.

## 2026-12-16: Visitors for a single day (live, 26f3a7b)

**For the team:** admin Visitors (both tabs) has Today, Yesterday and "Pick a day" next to Last 7, 30 and 90 days.
Every report on the page (visitors, sources, devices, pages, forms, places, shop funnel, journeys, products, sales by
source) then shows just that day, midnight to midnight India time. On a single day the page views chart is per hour.
Today's numbers are "so far" and refresh every minute.

## 2026-12-16: Meta tracking for every shopping step (live, 6230f6a)

The marketing team saw no "Add to Cart" in Meta Ads Manager. Adding from a product card (search, shop pages) told Meta
nothing; only the product page's button did. Other steps reached Meta only from the browser, which ad blockers, iPhones
and Instagram's own browser often block.

**For shoppers:** nothing changes on screen.

**For the marketing team:** Meta now hears every step from the shopper's browser and from our server, counted once:
product view, search, add to cart (product page and cards), start checkout, payment details, purchase, sign-ups
(waitlist, Insiders, newsletter), contact form and new accounts. Purchases also say pre-order or normal, online or cash
on delivery, and new or returning buyer. Two extra events come from our server later: `OrderDelivered` (a real sale for
cash on delivery) and `OrderCancelled`. Signed-in shoppers' details go to Meta hashed (scrambled one way) so more sales
are matched to ads, and a visitor who lands from an ad keeps Meta's click id for 90 days instead of 7 on iPhones. The
pixel also starts sooner, so more link clicks should count as landing page views.

**Before or after it goes live:** add the two Meta keys to the admin project on Vercel (same values as the storefront
project). In Meta: turn on Automatic Advanced Matching, leave "Conversions API with Meta, Connect now" alone (we already
send directly), and tag every ad with UTM values. Suggested privacy page line (edit in admin, Legal pages): "When you
sign in or buy, we send Meta a scrambled (hashed) copy of your email, phone, name and delivery area so it can measure
our ads. Tap Decline on the cookie bar to stop this."

## 2026-12-16: No more "tick this box" on forms (live, f692f5e)

Shoppers were stopped at sign-in by a required "I agree" tick box they hadn't noticed.

**For shoppers:** sign-in, the waitlist, the Insider application, the newsletter and "Write a review" show one line
above the button instead ("By signing in, you agree to the Privacy Policy and Terms."). Pressing the button is the
agreement. The optional "Send me offers on WhatsApp" box at checkout stays, unticked.

**For the team:** nothing to do. Agreements are still saved the same way; new waitlist and Insider rows carry the
versions `waitlist-v3` and `insiders-v2`.

## 2026-12-15: Page changes no longer fade the whole page (live, 13b809d)

Shoppers on slow phone connections saw the whole page fade with a squiggle in the middle, sometimes for half a minute,
and thought the site had broken.

**For shoppers:** tapping a link now shows a thin navy bar along the top and a small squiggle at the bottom; the page
stays fully visible. If a page hasn't arrived in 6 seconds it loads the normal way with the browser's own loading bar,
instead of keeping the faded screen up. The shops and the header and footer links are loaded in the background once a
page settles, so tapping them is instant on most connections. On computers, dragging a row of products with the mouse
no longer opens the card under the mouse a few seconds later.

**For the team:** speed reports now say when a visitor is inside Instagram's or Facebook's own browser (`in_app` on
every PostHog event), and the "gave up, reloaded" report is sent before the reload so it isn't lost.

## 2026-12-14: Email: send your own designed emails from admin (live, 3ada26b; prod migrated 2026-12-16)

Staff can send an email designed elsewhere to Insiders, customers and newsletter subscribers.

**For staff (admin, Audience > Email):**

- New email: pick the kind (offers and news, or about their order or membership), add the subject and preview line,
  upload the HTML file (or paste it) and its images. Images are matched to the HTML by file name.
- Blanks filled per person: `{{first_name}}`, `{{full_name}}`, `{{insider_code}}`, `{{unsubscribe_url}}`. A "Copy AI
  prompt" button gives a ready prompt to paste into ChatGPT, Claude or Gemini with the HTML, so it comes back with the
  blanks in and fixed for Gmail and Outlook.
- Each upload is checked: missing images, unknown blanks, Gmail's 100KB cut-off, images without descriptions, http
  links. Scripts, forms and embedded videos are removed. Live preview at computer and phone width.
- Choose people from one list (each email address once), send yourself a test, then send with a progress bar and Stop.
- Sent emails: every send with how many went out, failed or didn't finish, the email as sent, and "Send again to the
  ones that failed".

**Who gets what:** offers go only to Insiders and newsletter subscribers who agreed and haven't unsubscribed;
order and membership emails go to Insiders and anyone who bought. Offers carry an unsubscribe link (one click in Gmail
and Apple Mail); unsubscribing stops offers everywhere (this tool, Insider emails, the newsletter), never order emails.

**Before it goes live:** the owner runs the prod database migration (see `docs/OPEN_DECISIONS.md`).

## 2026-12-14: Site text, Phase 1, and blog posts in the sitemap (live, 8f2bb5e)

Staff can change the words on the site without a developer.

**For staff (admin, Website content > Site text):**

- Change the free-shipping strip, the main menu, the phone menu buttons, the whole footer (newsletter, link names,
  brand meaning, copyright) and every headline, paragraph and button on the homepage.
- Rename, reorder or hide the main menu links and the footer links.
- Edit the homepage title and description that Google shows.
- Save draft, look at it on the real site with Preview (computer or phone size), then Publish. Throw away changes you
  don't want. History lets you go back to any earlier publish.
- A few words with hand-drawn art around them are fixed, and say why. How-to: `docs/SITE_TEXT_GUIDE.md`.

**For shoppers:** nothing changes until someone publishes. With nothing published, every page was checked to be
identical to today, word for word and pixel for pixel, on phone and computer.

**Google:** the sitemap now lists every published blog post and Shop all, so Search Console finds them. Resubmit
`https://www.onwei.in/sitemap.xml` in Search Console.

**Done to go live:** prod database updated by the owner (`20261222100000_site_text`, three new tables), pushed, both
apps rebuilt, live pages checked. **Still to do:** the owner publishes one small change in admin and puts it back, to
try the full flow on prod.

**What's next:** Phases 2 to 4 of Site text are stopped. The owner has told the client that once pre-orders are done,
normal orders go live on Shopify (plan: `docs/SHOPIFY_BUILD_PLAN.md`). Phase 1 is still worth pushing: it gives the
team control of the main words until the switch.

**Found while checking costs:** every page with the header refreshes every 30 seconds (the pre-order ribbon's timer),
so the hourly refresh for content pages from the 2026-12-14 cost round is not taking effect. This predates Site text
and is listed in `docs/OPEN_DECISIONS.md` for a decision.

---

## 2026-12-14: GST invoices (live, switched off)

Admin Invoices makes GST invoices and credit notes, with a PDF the customer can download from their order. Nothing is
issued until the owner adds the GSTIN, HSN codes and rates, and switches it on. Defaults for the CA to confirm are in
`docs/OPEN_DECISIONS.md`.

## 2026-12-14: Lower hosting costs (live)

Each app only rebuilds when its own code changed. Legal, About, Contact and Insiders pages were set to refresh hourly
(see the 30-second note above). Vercel Speed Insights removed (PostHog covers page speed).

## 2026-12-14: Offers and gifts on product pages (live)

Product pages show the current lap's gift, the Insider gift and any coupon ticked "show on product page".

## 2026-12-12: Audit fixes, shop order, sign-in switches (live)

Pre-order ship dates never show a past date. Sign-in codes can be switched by channel (email, SMS, WhatsApp), with SMS
as automatic backup. Staff set the product order on the shop and the "Onwei loves" pill. Dates show as "10th-15th Dec".

## 2026-12-11: Shopper feedback round (live)

Clearer taps and hovers, arrows under sideways rows on phones, a calmer checkout on phones, a rebuilt Orders board
(To ship, Pre-orders, In transit, ...) and Customers page, Meta shop events, a separate WhatsApp section in admin,
support@onwei.in as the one shopper contact address.

## 2026-12-10: Pre-orders open to the public (live)

Prod moved from waitlist to pre-order mode. Real catalog (3 Pilates mats, 3 Pickleball paddles), one price per
product with every discount on the Coupons page, Insider week, warranty page and claims, legal details (company name,
CIN, Grievance Officer), WhatsApp order updates (built, off until templates are approved), review request emails,
customers can cancel before shipping, safer payment and refund handling.

## Earlier (2026-09 to 2026-11)

Storefront built from Figma (Home, Collection, Product, About, Contact, Blog, Insiders), admin CMS, PostHog visitor
analytics, waitlist and Insiders, printed Insider cards, commerce (codes, coupons, sign-in, cart, Razorpay and COD
checkout, account, returns), iThink delivery, Meta pixel, newsletter. Full history: `docs/COMMERCE_BUILD_PLAN.md`
(progress log) and git history.
