# Partial cash on delivery: plan (approved and built 2026-12-16, not live yet)

A shopper asked for it on 2026-12-16 (see `docs/OPEN_DECISIONS.md`). Partial COD means: pay a small part online now,
pay the rest in cash or UPI to the courier at the door.

Why shops do it: full COD orders get refused at the door often, and every refused parcel costs us delivery both ways
with nothing sold. A small advance filters out casual orders and covers that cost, while still letting people who
don't trust paying everything online buy from us.

## 1. What already exists (so the build is small)

| Piece               | Today                                                                       | Reused for partial COD                     |
| ------------------- | --------------------------------------------------------------------------- | ------------------------------------------ |
| Razorpay checkout   | Takes the full total, confirms the order on payment                         | Takes only the advance                     |
| COD orders          | `paymentMethod = COD`, confirmed straight away, COD fee, min/max limits     | Same method, plus an advance               |
| iThink parcel       | `cod_amount` is already "total minus online payments" (`orderShipments.ts`) | Courier collects only the rest, no change  |
| PIN check           | iThink says if COD works at a PIN                                           | Same rule                                  |
| Mark cash collected | Records a payment for the full total                                        | Must record only the rest                  |
| COD money page      | Compares iThink's payout with the order total                               | Must compare with the rest                 |
| Refunds             | Razorpay refund for online, UPI payout for COD returns                      | Both, split by what was paid how           |
| Credits             | Personal coupon (12 months) used for pre-order credits                      | Option for refused parcels                 |
| Coupons             | "Prepaid only" coupons refused for COD                                      | Partial COD counts as COD (decision below) |

## 2. Journeys

### Customer

1. Cart and checkout as today. At "Pay", three choices (only the ones switched on show):
   - Pay online (full amount).
   - **Pay ₹199 now, ₹1,100 on delivery** (the numbers are the real ones for this order).
   - Cash on delivery (full), if the owner turns it on. The client wants full COD off for now.
2. Under the partial COD choice, one plain line: "Pay ₹199 now to confirm. Pay the rest in cash or UPI when it
   arrives." (owner, 2026-12-16: no refund line on the card)
3. Review step shows: total, "Pay now ₹199", "Pay on delivery ₹1,100". Button: "Pay ₹199 and place order".
4. Razorpay opens for ₹199. Same hold, retry and failure page as a normal online payment. Unpaid after the hold:
   the order is cancelled and stock goes back, like today.
5. Success page, email and WhatsApp: "Paid ₹199. Keep ₹1,100 ready for the courier (cash or UPI)."
6. Out for delivery message (WhatsApp template 4): add the amount to keep ready.
7. At the door: pays the courier the rest. Order page shows "Paid ₹199 online, ₹1,100 on delivery".
8. Cancels before shipping: the ₹199 goes back to the card or UPI it came from (Razorpay refund).
9. Refuses at the door: the ₹199 is refunded once staff see the parcel coming back (D4).
10. Returns after delivery: refund of the full item value. The online part goes back through Razorpay, the cash part
    to the UPI id they give (the return form already asks for it on COD orders).

### Admin (ops staff)

1. COD money > Settings: switches for full COD and part payment, each for normal orders and pre-orders; advance
   amount; part payment COD fee. All in plain words.
2. Orders list: payment shows "Part paid". Filter by it.
3. Order page money card: "Paid online ₹199 (Razorpay id) · To collect ₹1,100 · Collected on <date>".
4. Order goes to iThink by itself once the advance is paid (same as a paid order today).
5. "Mark cash collected" records ₹1,100, not the total.
6. COD money page: expects ₹1,100 from iThink for this order and flags any other amount.
7. Cancel: cancels the iThink booking (as today), then offers "Refund ₹199" (needs refund permission).
8. Refused parcel (comes back as RTO): order flagged "Refund the advance", staff press "Refund advance".
9. Refund on a return: the box shows the split (Razorpay part and UPI part) and staff confirm.
10. Audit rows on every money step, as the rules require.

### iThink (account manager and courier)

Nothing new to build on their side. A partial COD parcel is a normal COD parcel with a smaller amount:

- Our Add Order call sends `payment_mode: COD` and `cod_amount` = the rest. The courier collects only that.
- Label and courier app show the rest, not the total.
- They pay the rest into our bank in the normal COD payout.

Questions for the account manager before launch (drafted in section 5).

## 3. Money rules (pricing)

- **Advance amount (D1).** Flat amount set in admin, default ₹199, capped at the order total. If the advance would
  cover the whole total, the order is simply paid online.
- **COD fee (D2).** Its own fee set in admin, default ₹0. Added to the amount collected at the door, not the advance.
  iThink still charges us its COD handling charge on the amount it collects.
- **Discounts.** The engine works out the total exactly as for COD. Then the advance is taken off the top. Delivery
  fee and COD fee are never discounted (existing rule 6).
- **Prepaid-only coupons (D3).** Refused for part payment ("This code is for orders paid fully online").
- **COD limits.** The existing min and max order value for COD apply to part payment too.
- **GST invoice.** Same lines and totals. Only the payment note changes: "₹199 paid online, ₹1,100 cash on
  delivery".
- **Meta ads.** Purchase is sent when the advance is paid, with the full order value (a committed order).
- **Pre-orders.** The pre-order price (lap discount, gifts) is worked out as today; the cash options only change how
  it is paid. Gifts and lap prices are locked when the order is placed (for part payment: when the advance is paid).

## 4. Owner decisions (2026-12-16)

| #   | Question                                 | Decision                                                                                                                                                                                                                                         |
| --- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | Advance amount                           | Editable in admin (flat rupee amount, default ₹199, never more than the total)                                                                                                                                                                   |
| D2  | COD fee on part payment                  | Editable in admin, its own fee (separate from the full COD fee)                                                                                                                                                                                  |
| D3  | "Prepaid only" coupons with part payment | Not allowed                                                                                                                                                                                                                                      |
| D4  | Parcel refused at the door               | Advance is refunded in full to where it came from (Razorpay)                                                                                                                                                                                     |
| D5  | Pre-orders                               | Pre-orders were Insiders only until 2026-12-15; from tier 1 they are open to everyone (already a per-tier admin switch, "Insiders only"). Full COD and part payment must be switchable everywhere: normal orders and pre-orders, each on its own |
| D6  | Full COD                                 | A switch like the rest (normal orders and pre-orders separately). Stays off until the owner turns it on                                                                                                                                          |
| D7  | Build now or wait for Shopify            | Build now                                                                                                                                                                                                                                        |

### The switches (admin, COD money > Settings)

|                       | Normal orders           | Pre-orders                                  |
| --------------------- | ----------------------- | ------------------------------------------- |
| Full cash on delivery | on / off (exists today) | on / off (new; today pre-orders refuse COD) |
| Part payment          | on / off (new)          | on / off (new)                              |

Shared values: full COD fee (exists), part payment advance (new), part payment COD fee (new), COD min and max order
value (exist, apply to both cash options). Pre-orders with any cash option still go to iThink by staff from the order
page, as today; the parcel carries the amount still due.

### Refused parcel (D4) in practice

When iThink reports the parcel is coming back (RTO), the order is already flagged. The flag now says "Refund the
₹199 advance" and the order page shows a "Refund advance" button with the amount filled in (needs the refund
permission, audit row). Not automatic: staff confirm the parcel is really coming back, because iThink sometimes moves a
parcel to RTO and then delivers it after a reattempt. The checkout line becomes: "If you refuse the parcel, we refund
the ₹199."

## 5. Drafts

### Checkout copy (storefront)

- Choice title: "Pay ₹199 now, rest on delivery"
- Help line: "Pay ₹1,101 in cash or UPI when it arrives."
- Button: "Pay ₹199 and place order"
- Success: "Order placed. You paid ₹199. Keep ₹1,100 ready when it arrives."
- Not allowed (limits or PIN): "Part payment isn't available for this order. Pay online instead."

### Email and WhatsApp

- Confirmation email totals block: "Paid online ₹199" and "To pay on delivery ₹1,100".
- Order confirmed WhatsApp template: needs one more blank for the amount, or a new template
  (`onwei_order_part_paid`, Utility). Out for delivery template: "Please keep ₹{{3}} ready." Both need Gupshup approval.

### iThink's answers (2026-12-16)

- Send the advance in `advance_amount` and the balance in `cod_amount` (done the same day).
- COD money is paid on the first Friday after delivery + 7 days.
- Still to confirm: whether `cod_amount` is needed alongside `advance_amount` (we send both), the COD charge base, UPI at
  the door, RTO cost.

### Message to the iThink account manager

> We're adding part payment: the customer pays some online and the rest by COD. We'll book these as COD with
> `cod_amount` set to the amount still due (lower than the invoice value). Please confirm:
>
> 1. The courier collects only `cod_amount`, and the label shows that amount.
> 2. Your COD charge is worked out on `cod_amount`, not the full order value.
> 3. The remittance for these orders is `cod_amount`.
> 4. Can couriers take UPI at the door for COD, and does it reach us the same way?
> 5. RTO charges for a refused COD parcel, so we can set the advance.

### Terms (Returns and refunds)

New short paragraph for "Part payment orders": what is refunded on cancel, return and refusal (from D4). Goes in
through admin Legal pages, like the pre-order terms.

## 6. Build steps (after the decisions)

1. **Schema (one additive migration, prod first).** `Order.codAdvance` (amount paid online on a COD order, default
   0). `StoreSetting`: `partCodEnabled`, `partCodAdvance`, `partCodFee`, `codPreorderEnabled`,
   `partCodPreorderEnabled`. Order keeps `paymentMethod = COD`; `codAdvance > 0` marks part payment. `StoreSetting` is read on every cart view, so prod must be migrated before the push.
2. **Core money (`packages/core`).** `advanceFor(settings, total)` and `codDueFor(order)` in one place; pricing engine
   takes payment choice `PART_COD` (counts as COD for coupons and limits). Unit tests.
3. **Place order (normal and pre-order).** Remove the "pre-orders are online only" block and use the switches.
   Full COD confirms at once (as today). Part payment creates a COD order with `codAdvance`, PENDING with a stock hold, and a Razorpay order
   for the advance only. Payment verify and webhook confirm it (same compare-and-set path as online orders).
4. **Delivery.** Nothing new in the parcel builder (it already subtracts online payments); one test to prove it.
5. **Admin.** Switches and amounts, order money card, "Mark cash collected" amount, COD money expected amount, cancel with
   advance refund, refused-parcel button, return refund split, list label and filter.
6. **Storefront.** A third payment card in the existing checkout style (same as the "Cash on delivery" card), shown
   for pre-orders too when switched on. Review lines "Pay now" and "Pay on delivery", button "Pay ₹199 and place
   order", success page, account order page, emails. No Figma for this card: layout approved by the owner 2026-12-16.
7. **Messages.** Email copy, WhatsApp template changes (Gupshup approval), Terms paragraph.
8. **Tests.** Unit (advance math, limits, coupons), integration (place, pay, confirm; cancel refund; collect;
   remittance match; refused parcel), e2e on checkout.
9. **Docs.** `FEATURES.md`, `RELEASE_NOTES.md`, `OPEN_DECISIONS.md`, `TEST_PLAN.md`.

Rough size: about 3 to 4 days of work including tests, plus Gupshup template approval time.
