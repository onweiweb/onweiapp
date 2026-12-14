# Onwei on Shopify: build plan

A plan to rebuild the Onwei store (www.onwei.in) on Shopify. Written in simple steps so it can be handed to Shopify
AI (Sidekick) one module at a time, with a checklist for each module.

## Timeline (agreed with the client, 2026-12-14)

The current site runs the pre-order campaign until it ends (last lap ends 11 Jan 2027). Normal orders then go live on
Shopify. Until then, build and test the Shopify store in the background:

| When                      | What                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| Now to end of December    | Modules 1 to 9 (set-up, theme, products, offers, Insiders, sign-in, checkout, delivery, GST) |
| Early January             | Modules 10 to 16 (orders, messages, reviews, pages, tracking, redirects, data)               |
| Week before the switch    | Module 17 (full testing on real phones) and the last data import                             |
| After pre-orders are done | Module 18 (switch the domain), then Module 19 (handover)                                     |

## How to use this plan

- Work one module at a time, in order. Paste the module into Shopify AI and ask it to help with each step.
- Some steps need a person: buying apps, signing up with outside services (Razorpay, iThink, MSG91, Gupshup), and
  approving costs. These are marked **(owner)**.
- Some steps need theme code. Shopify AI can help write it; a Shopify developer should check it. These are marked
  **(developer)**.
- Build everything on the new Shopify store while www.onwei.in keeps running. Switch the domain only in Module 18.
- Anything marked **confirm** must be checked against the current Onwei admin before it is set.

## About Onwei (facts for Shopify AI)

- **What it is:** an Indian sports brand selling Pilates mats and Pickleball paddles. Sells only in India, in rupees.
- **Products today:** 6 (3 Pilates mats, 3 Pickleball paddles). One price per product (the MRP). All discounts come
  from discount rules, never from a second price on the product.
- **Customers:** mostly on phones. Many want to sign in with their phone number, by SMS or WhatsApp code. Cash on
  delivery (COD) is important.
- **Insiders:** a members club. Members apply, the owner approves, they get a member ID (looks like WEI1234), a
  printed member card posted to them, and a member discount.
- **Brand colours:** navy `#161845`, lime `#EDED86`, lilac `#8E94CA`, beige `#EAE8D6`, near-black `#131112`,
  white `#FFFFFF`.
- **Fonts:** Author (headlines, licensed, files in the current site), Space Mono (body text), Raleway (buttons),
  Caveat (handwritten notes), Summer Mood (licensed, files in the current site).
- **Design:** the full design is in Figma (Homepage, Collection, Product, About, Contact, Blog, Insiders), desktop and
  mobile. Hand-drawn art (arrows, circles, underlines, stamps) is part of the look.
- **Contact address shoppers see:** support@onwei.in. Staff login and order alerts go to admin@onwei.in.
- **Shop rules today (confirm values in current admin > Settings):** free delivery above a set amount (₹999 is the
  default), delivery fee (₹99 default), COD fee (₹49 default), returns within 7 days of delivery, damaged items
  reported within 10 days.
- **Delivery partner:** iThink Logistics. Boxes: Pilates 66 x 15.2 x 15.2 cm, Pickleball 63.5 x 43.2 x 10.2 cm, empty
  box 300 g each. Product weights are in the current admin.
- **GST:** yoga mats 18%, pickleball 5% (CA to confirm HSN codes). GSTIN to be added by the owner.
- **Messaging:** SMS through MSG91 (DLT registered), WhatsApp through Gupshup (approved templates exist).

---

## Module 1: Store set-up

**Goal:** a clean Shopify store with the right owner, plan and basic details.

1. **(owner)** Create the store with the client's own email as the store owner. The developer is added as a staff
   member, not the owner.
2. **(owner)** Pick a plan. Compare the fee per order for an outside payment gateway (Shopify Payments is not
   available in India), and pick the plan where fees plus monthly price are lowest at the expected order volume.
3. Set store name "Onwei", country India, currency INR, time zone Asia/Kolkata, units metric (kg, cm).
4. Set the store contact email (support@onwei.in) and sender email. Verify the onwei.in domain for email sending.
5. Turn on two-step login for the owner and every staff account.
6. Add staff with only the access they need (orders and fulfilment staff do not need settings or billing).

**Checklist**

- [ ] Client is the store owner; developer is staff
- [ ] Plan chosen and fees compared
- [ ] India, INR, Asia/Kolkata, metric
- [ ] support@onwei.in set as contact and sender, domain verified for email
- [ ] Two-step login on for everyone
- [ ] Staff roles set with least access

---

## Module 2: Look and feel (theme)

**Goal:** the store looks like the Figma design on phones and computers.

1. **(developer)** Start from a fast Online Store 2.0 theme (for example Dawn) and build Onwei's sections from Figma.
   Every section must be editable in the theme editor: text, buttons, photos, and moving sections up or down.
2. Add the brand colours and fonts from "About Onwei" as theme settings. Upload Author and Summer Mood font files
   (licensed) and load Space Mono, Raleway and Caveat.
3. Export the hand-drawn art from Figma as SVG files (trim any background boxes Figma adds) and upload them to Files.
4. Build these templates:
   - **Header:** top strip (free delivery line and tagline), logo, menu, search, account and bag icons. Phone menu
     with Search, Account and Contact buttons.
   - **Footer:** newsletter signup, link columns (Shop, About, Policies), social icons (Instagram, LinkedIn, Facebook,
     YouTube, Spotify), the "on-wei" brand meaning block, copyright.
   - **Homepage:** two banners (Pilates first, Pickleball second) with button and handwritten note, scrolling ticker,
     About Onwei block with photo, shop row with Pickleball and Pilates tabs, reviews wall with "Chosen by N+
     everyday movers", video section with three value cards, Join the Movement block, latest 3 blog posts, Instagram
     row.
   - **Collection page:** illustrated "Shop all" header with the hand-drawn circle around the category name, sort,
     product cards with the "Onwei loves" pill, reviews, video, Join the Movement.
   - **Product page:** photo gallery (swipe on phones, zoom), title, MRP and Insider price, feature chips, Add to bag
     and Buy now, warranty line, offers and gifts row, score bars, "Find your wei" comparison table, trust strip,
     FAQs, reviews with photos, related products.
   - **Pages:** About (Our story with founder bios), Contact (form and company details), Insiders (apply), Warranty
     (policy and claim form), blog list and blog post.
5. Keep every size readable on small phones and check at 360, 390, 768, 1024, 1440 and 1920 wide.
6. Make sure images load fast (right sizes, lazy loading below the fold, not inside sideways rows).

**Checklist**

- [ ] Theme sections match Figma on phone and computer
- [ ] Every text, photo and button editable in the theme editor; sections can be reordered
- [ ] Colours and all five fonts set
- [ ] Hand-drawn art exported clean (no background boxes)
- [ ] Header, footer, homepage, collection, product, About, Contact, Insiders, Warranty, blog templates done
- [ ] Checked at 6 screen widths, no sideways scrolling
- [ ] Page speed checked on a phone

---

## Module 3: Products and collections

**Goal:** all products listed with every detail the current product pages show.

1. Create the 6 products with: title, description, photos (in order, with alt text), variants (colour, if any),
   price (MRP), SKU, weight, stock, country of origin, HSN code.
2. Create custom fields (metafields) for the extra product details and fill them:
   - feature chips (short list)
   - score bars (for example power, grip, comfort as numbers)
   - comparison rows for "Find your wei"
   - warranty line
   - pre-order or shipping note (optional)
   - product FAQs (question and answer list)
3. Create collections: **Pickleball**, **Pilates**, and **All** (Shop all). Set the order of products in each by hand
   (same order as the current shop).
4. Add a product tag `onwei-loves` for products that show the "Onwei loves" pill; the theme shows the pill for that
   tag. The pill's words are a theme setting.
5. Create a hidden "Gift" product type for free gifts (mystery boxes) so they never show in the shop but can be added
   by discount rules.
6. Set each product's search title and description (SEO).

**Checklist**

- [ ] 6 products with photos, alt text, variants, MRP, SKU, weight, stock, country of origin, HSN
- [ ] Metafields made and filled: chips, score bars, comparison rows, warranty line, FAQs
- [ ] Collections Pickleball, Pilates, All, in the right order
- [ ] `onwei-loves` tag and pill working
- [ ] Gift products hidden from the shop
- [ ] SEO title and description on every product

---

## Module 4: Prices and discounts

**Goal:** one price per product, and every offer run by Shopify discounts.

1. Keep each product's price as its MRP. Do not use "compare at" prices for offers.
2. Make the regular offers as Shopify discounts:
   - automatic discounts for store-wide offers (when running)
   - discount codes (coupons) with limits: start and end date, total uses, one use per customer, minimum order,
     which products
   - free gift with purchase (buy X, get gift product free)
3. Decide how discounts combine (which ones can stack) and set "combines with" on each.
4. Round percentage discounts so prices show whole rupees (check how Shopify rounds; adjust the % if prices show
   paise).
5. Move the active coupon codes from the current admin (confirm which ones are still live).

**Checklist**

- [ ] Price = MRP on every product
- [ ] Automatic discounts, coupon codes and gift-with-purchase set up
- [ ] Stacking rules set and tested
- [ ] No price shows paise
- [ ] Live coupons moved over

---

## Module 5: Insiders (members club)

**Goal:** people apply, the owner approves, members get a member ID, a member price, a printed card, and invite
rewards.

1. **Member tag:** every approved member gets the customer tag `insider`. Everything else uses this tag.
2. **Apply and approve:** **(owner)** install an approval or membership app (for example Inner Circle or WBL Prime
   Membership) or use a signup form plus Shopify Flow. Flow: when staff approve an application, add the `insider` tag,
   give the member ID, and send the welcome message.
3. **Member ID:** a customer field (metafield) `insider_id`, format WEI plus 4 digits. Flow or the app gives the next
   free ID on approval. Pre-printed cards already have IDs: keep that list (from the current admin) and use those
   first.
4. **Member price:** **(owner)** install a member-pricing app (for example TagPrice or Members Win) so product pages
   show the Insider price to members and apply it at checkout. Or use a Shopify discount limited to the Insider
   customer group if the price only needs to show at checkout. Set the member % (**confirm** with owner).
5. **Insider card on My Account:** **(developer)** a theme block on the account page that looks like the printed card
   and shows the member's name and member ID.
6. **Posting the printed card:** create a hidden ₹0 product "Insider card" (weight and envelope size from the current
   admin). Flow creates an order for it when a member is approved and has a card address, so the iThink app books the
   parcel like any order.
7. **Printing more cards:** export members and unused member IDs to a spreadsheet; send each batch to the printer with
   a batch number.
8. **Invite rewards:** **(owner)** install a referral app (ReferralCandy or Smile type). Only members can invite; set
   the reward (**confirm**).
9. **Join switch:** the app or form setting decides if anyone can apply or only invited people.
10. **Messages to members:** use the `insider` tag as the audience in Shopify Email (or Klaviyo) and the WhatsApp
    marketing app.
11. **Leaving the club:** test that removing a member also removes the tag and the member price.

**Checklist**

- [ ] `insider` tag drives everything
- [ ] Apply form, owner approval, welcome message working
- [ ] Member ID given on approval, pre-printed IDs used first
- [ ] Member price shows on product pages for members and applies at checkout
- [ ] Insider card shows on My Account
- [ ] Card order created and booked with iThink on approval
- [ ] Card batch export works
- [ ] Invite rewards working
- [ ] Open or invite-only switch working
- [ ] Removing a member removes tag and price

---

## Module 6: Sign-in with phone and WhatsApp

**Goal:** shoppers sign in with email, phone number by SMS, or phone number by WhatsApp.

1. **(owner)** Install a phone login app that can send codes through Onwei's own MSG91 (SMS) and Gupshup (WhatsApp)
   accounts (for example Prizma OTP Login; check the app supports both). This keeps the approved DLT SMS template and
   the approved WhatsApp sign-in template.
2. Connect MSG91 and Gupshup in the app. Use the existing approved templates; submit new ones only if the app needs a
   different format.
3. Keep email sign-in (Shopify's own code by email) as well.
4. If a WhatsApp code fails, the app should offer SMS. Test this.
5. Set limits so one number can't ask for many codes in a row.
6. Make sure a customer who signs in by phone and later by email ends up as one customer, not two.

**Checklist**

- [ ] Phone login app installed and connected to MSG91 and Gupshup
- [ ] SMS code works (real Indian number)
- [ ] WhatsApp code works
- [ ] Email code still works
- [ ] Fallback to SMS when WhatsApp fails
- [ ] Code limits per number set
- [ ] No duplicate customers from mixed sign-in

---

## Module 7: Checkout and payments

**Goal:** a fast phone-first checkout with online payment and cash on delivery.

1. **(owner)** Choose a checkout app made for India (GoKwik or Shopflo type): phone code at checkout, saved addresses,
   PIN code check, COD controls. Check it works with Razorpay and the iThink app before buying.
2. **(owner)** Install Razorpay for Shopify with Onwei's Razorpay account. Turn on UPI, cards, net banking, wallets.
3. Turn on cash on delivery. Add the COD fee (**confirm** amount) and rules (for example COD only below an order
   amount, or code check before COD).
4. Checkout always asks for email and phone (so every order gets its email and WhatsApp updates).
5. Add an optional, unticked box: "Send me offers and news on WhatsApp". Save it as marketing consent.
6. Show the delivery date estimate in checkout (from the iThink app or a delivery-date app).
7. Test a paid order, a failed payment, a payment retry, and a COD order.

**Checklist**

- [ ] Checkout app works with Razorpay and iThink
- [ ] Razorpay live with UPI, cards, net banking, wallets
- [ ] COD on with fee and rules
- [ ] Email and phone required
- [ ] WhatsApp offers box (unticked) saves consent
- [ ] Delivery date shown
- [ ] Paid, failed, retried and COD orders tested

---

## Module 8: Shipping and delivery

**Goal:** every order and Insider card ships through iThink with tracking.

1. Shipping zone: India only.
2. Rates: free above the free-delivery amount, otherwise the delivery fee (**confirm** both).
3. **(owner)** Install the iThink Logistics app and connect the Onwei iThink account. Set the pickup address.
4. Set package sizes: Pilates box, Pickleball box, Insider card envelope (sizes in "About Onwei").
5. Orders are booked with iThink when staff fulfil them (or automatically, if the owner wants).
6. Tracking link goes to the customer by email and WhatsApp when the order ships.
7. Handle failed deliveries (customer not home, wrong address): staff see them and act.
8. Return pickups booked through iThink.

**Checklist**

- [ ] India-only zone with free-above and fee rates
- [ ] iThink app connected, pickup address set
- [ ] Box and envelope sizes set
- [ ] Booking on fulfil works, tracking number saved
- [ ] Tracking sent by email and WhatsApp
- [ ] Failed deliveries visible to staff
- [ ] Return pickup tested

---

## Module 9: Taxes and GST invoices

**Goal:** GST charged correctly and a GST invoice for every order.

1. Prices include tax. Set India taxes in Shopify.
2. Set HSN code and GST rate per product (mats 18%, pickleball 5%, **CA to confirm**). Shipping and COD fees taxed as
   the CA advises.
3. **(owner)** Install a GST invoice app. Add GSTIN, legal name, registered address, invoice number format (one series
   per financial year, restarting each April).
4. Invoice made when the order is paid or delivered (**confirm**), attached to the email, downloadable from My Account.
5. Credit notes made for refunds.
6. Test an order inside Onwei's state (CGST + SGST) and one outside (IGST).

**Checklist**

- [ ] Taxes included in prices
- [ ] HSN and GST rate on every product (CA confirmed)
- [ ] GST app set with GSTIN, address, numbering
- [ ] Invoice emailed and downloadable
- [ ] Credit notes on refunds
- [ ] Same-state and other-state orders tested

---

## Module 10: Orders, cancellations, returns and refunds

**Goal:** staff handle every order easily; customers can help themselves.

1. Staff order view: filters for To ship, In transit, Delivered, Returns, Cancelled, Unpaid (use saved views in
   Orders).
2. Customers can cancel their own order from My Account before it ships (app or Flow). Stock goes back, the payment is
   refunded in full, the customer gets an email and WhatsApp, staff get an alert.
3. Returns: customers start a return from My Account within 7 days of delivery (unused, original packaging).
   Damaged items within 10 days with photos. Return pickup through iThink.
4. Refunds go back to the original payment method within 5 to 7 working days; send the refund email.
5. COD orders: track money collected by iThink and paid to Onwei (iThink reports).
6. Staff get an email for every new order (sent to admin@onwei.in).

**Checklist**

- [ ] Saved order views for each stage
- [ ] Customer self-cancel before shipping
- [ ] Self-serve returns with the 7 and 10 day rules
- [ ] Refund emails
- [ ] COD money tracking
- [ ] New-order alert to admin@onwei.in

---

## Module 11: Emails and WhatsApp messages

**Goal:** customers hear from Onwei at every step, in Onwei's style.

1. Restyle Shopify's notification emails with Onwei colours, logo and fonts. Reply-to support@onwei.in.
2. Emails: order confirmed, pre-order confirmed (if used), shipped (with tracking), out for delivery, delivered,
   cancelled, refunded, return updates, account sign-in code, Insider welcome, Insider card shipped.
3. **(owner)** Install a WhatsApp app that works with Gupshup (or Interakt/WATI) for order updates. Use Utility
   templates for: order confirmed, shipped, out for delivery, delivered, cancelled, refunded. Each has a "View order"
   button to the customer's order page. Drafts already exist in the current project
   (`docs/WHATSAPP_ORDER_TEMPLATES.md`).
4. Marketing messages only to people who said yes (email or WhatsApp consent). STOP replies unsubscribe them.
5. Newsletter: Shopify Email (or Klaviyo) with one-click unsubscribe.

**Checklist**

- [ ] All notification emails restyled, reply-to support@onwei.in
- [ ] Every order step has an email
- [ ] WhatsApp order updates connected with approved Utility templates
- [ ] Marketing only to consented people, STOP works
- [ ] Newsletter tool with one-click unsubscribe

---

## Module 12: Reviews

**Goal:** real reviews with photos on product pages, the homepage and collections.

1. **(owner)** Install a reviews app (Judge.me type). Import the current reviews (with verified flag, photos, videos).
2. Show reviews on the product page, the homepage reviews wall and collection pages. Hide the section when a product
   has no reviews.
3. Review request email (and WhatsApp, optional) 5 days after delivery, once per order, with star links.
4. New reviews wait for owner approval before showing.

**Checklist**

- [ ] Reviews app installed, old reviews imported with photos
- [ ] Shown on product, homepage and collection; hidden when empty
- [ ] Review request after delivery
- [ ] Approval before showing

---

## Module 13: Pages, blog and legal

**Goal:** every content page and every legal detail the law needs.

1. Pages: About (Our story), Contact (form, company details), Insiders (apply), Warranty (policy text and claim form
   with photo or video upload), Shipping and returns.
2. Blog "Journal": move every post with its cover photo, date and text.
3. Policies (Settings > Policies): Privacy, Terms, Refund, Shipping. Copy the current text from the current admin
   (Legal pages), not from older files.
4. Legal details (Companies Act and E-Commerce Rules): company name, CIN, registered address and Grievance Officer
   (name, email, phone) on the Contact page; Grievance Officer also on Terms and Refunds. Acknowledge complaints within
   48 hours, resolve within one month.
5. Contact and warranty forms send an automatic reply (contact: within 48 hours; warranty: within one month) and alert
   support@onwei.in.
6. Newsletter signup in the footer saves email consent.

**Checklist**

- [ ] About, Contact, Insiders, Warranty, Shipping and returns pages
- [ ] All blog posts moved
- [ ] Privacy, Terms, Refund, Shipping policies copied from the current live text
- [ ] Company name, CIN, address, Grievance Officer shown where required
- [ ] Contact and warranty forms with auto-reply and staff alert
- [ ] Newsletter signup with consent

---

## Module 14: Marketing and tracking

**Goal:** keep ads and reports working.

1. **(owner)** Connect the Facebook and Instagram channel with Onwei's Meta Pixel (server events on). Check events in
   Meta Events Manager: page view, view product, add to bag, start checkout, purchase.
2. Connect Google (Google and YouTube channel) for Shopping and Analytics.
3. Turn on Shopify's cookie banner for India; ad tracking off if the visitor declines.
4. UTM links: keep using them in ads and WhatsApp; check they show in Shopify's reports.
5. Optional: PostHog through a custom pixel, if the owner wants the current visitor reports.
6. Make a product feed for Meta and Google (comes with the channels).

**Checklist**

- [ ] Meta channel with pixel and server events, all 5 events seen
- [ ] Google channel connected
- [ ] Cookie banner on, decline respected
- [ ] UTM links show in reports
- [ ] Product feeds live in Meta and Google

---

## Module 15: Search engines and old links

**Goal:** Google rankings and every old link keep working.

1. Add 301 redirects (Online Store > Navigation > URL redirects):

| Old link               | New link                                 |
| ---------------------- | ---------------------------------------- |
| /collection/all        | /collections/all                         |
| /collection/pickleball | /collections/pickleball                  |
| /collection/pilates    | /collections/pilates                     |
| /product/{name}        | /products/{name} (one row per product)   |
| /journal               | /blogs/journal                           |
| /journal/{post}        | /blogs/journal/{post} (one row per post) |
| /about                 | /pages/about                             |
| /contact               | /pages/contact                           |
| /insiders              | /pages/insiders                          |
| /warranty              | /pages/warranty                          |
| /privacy               | /policies/privacy-policy                 |
| /terms                 | /policies/terms-of-service               |
| /refunds               | /policies/refund-policy                  |
| /ontheway              | /                                        |

2. Keep product and post handles (the end of the link) the same as today.
3. Set the homepage title (not just "Home") and share image for WhatsApp and social previews.
4. After the switch, submit the new sitemap in Google Search Console.

**Checklist**

- [ ] Every old link redirects (test each one)
- [ ] Handles match the current links
- [ ] Homepage title and share image set
- [ ] Sitemap submitted after launch

---

## Module 16: Moving the data

**Goal:** bring everything over without losing customers' consent.

1. Use an import app (Matrixify type) for big imports.
2. Products and photos (Module 3).
3. Customers: name, email, phone, addresses. Bring each person's marketing consent separately for email and WhatsApp;
   never mark someone as subscribed who didn't agree.
4. Insiders: tag `insider`, member ID, card address, join date. Pending applications go into the approval app.
5. Unused printed member IDs: keep as a spreadsheet (Module 5).
6. Reviews (Module 12), blog posts (Module 13), live coupon codes (Module 4).
7. Past orders: import if the owner wants order history in Shopify (customers can then see them in My Account). Keep
   the old admin read-only either way.
8. Update the privacy policy: Shopify and the apps now hold customer data.

**Checklist**

- [ ] Products, customers (with separate email and WhatsApp consent), Insiders, reviews, posts, coupons imported
- [ ] Counts match the current admin (customers, Insiders, reviews)
- [ ] Past orders imported (if wanted)
- [ ] Privacy policy updated

---

## Module 17: Testing before launch

Test on real phones (Android and iPhone) and a computer.

- [ ] Browse every page; looks match Figma
- [ ] Sign in by email, SMS and WhatsApp
- [ ] Non-member and member see the right prices
- [ ] Coupon, automatic offer and free gift work and stack as planned
- [ ] Pay online (UPI and card), fail a payment, retry, pay COD
- [ ] Order emails and WhatsApp messages arrive at each step
- [ ] iThink booking, tracking, delivered status
- [ ] Customer cancels before shipping, gets refund
- [ ] Return started, pickup booked, refund done, credit note made
- [ ] GST invoice correct (same state and other state)
- [ ] Insider apply, approve, member ID, card order, invite reward
- [ ] Contact and warranty forms with auto-reply
- [ ] Review request after delivery
- [ ] Meta events seen
- [ ] Every old link redirects
- [ ] Page speed OK on a phone

---

## Module 18: Launch day (switching the domain)

Do this after the last pre-order lap ends (11 Jan 2027) and open pre-orders are shipped or handled on the current
site.

1. Pick a quiet time. Tell staff.
2. Do the last data import (new customers and Insiders since the first import).
3. **(owner)** Connect onwei.in and www.onwei.in to Shopify; make www the main one. Keep email DNS records (SPF, DKIM)
   as they are.
4. Check the site, place a real order, refund it.
5. Email and WhatsApp customers and Insiders: the site moved, sign in with your phone or email.
6. Submit the sitemap in Google Search Console.
7. Keep the old admin running read-only until returns on old orders close (at least 30 days), for old invoices and
   refunds.

**Checklist**

- [ ] Final import done
- [ ] Domain connected, www main, email DNS untouched
- [ ] Real order placed and refunded
- [ ] Customers and Insiders told
- [ ] Sitemap submitted
- [ ] Old admin kept read-only

---

## Module 19: Handover

**Goal:** the client runs the store without the developer.

1. Client owns the Shopify store and pays Shopify and every app directly.
2. Client owns Razorpay, iThink, MSG91, Gupshup, Meta, Google and the domain, with two-step login.
3. List every app, what it does, its monthly cost and who to contact.
4. Short how-to for staff: change words and photos in the theme editor, add a product, run an offer, approve an
   Insider, handle an order, return and refund.
5. Remove or lower access for the developer and test accounts.

**Checklist**

- [ ] Client owns store, billing and all outside accounts
- [ ] App list with costs
- [ ] Staff how-to written
- [ ] Developer and test access reduced

---

## Questions to settle with the owner first

1. Insider member discount: one fixed %? How much?
2. Invite rewards: what does the inviter get, and the new member?
3. GST invoice: made when paid or when delivered? HSN codes from the CA.
4. COD: any limits (maximum order value, code check)?
5. Free delivery amount, delivery fee, COD fee (current values).
6. Past orders: import into Shopify or keep in the old admin only?
7. Monthly budget for apps.
8. Pixel-perfect Figma theme, or close to Figma using a ready theme (faster, cheaper)?
