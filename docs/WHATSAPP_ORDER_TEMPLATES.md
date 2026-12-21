# WhatsApp order update templates

Seven drafts to submit in Gupshup (Templates > Add template) for the order updates that are built but switched off.
Written 2026-12-11.

**How to submit each one**

- Category: **Utility** (not Marketing). Language: English.
- Keep the wording plain and about the order. A word like "offer", "discount" or "shop now" gets a template moved to
  Marketing or rejected. That is why six Insider templates were rejected in November.
- Button (all seven): type **Visit website**, text `View order`, dynamic URL
  `https://www.onwei.in/account/orders/{{1}}`. Sample value: `ONW1021`.
- Gupshup asks for a sample for every `{{n}}`. Use the samples given under each template.

**After Meta approves one**

Admin > WhatsApp templates > pick the matching message > choose the approved template > match each `{{n}}` to the value
in the "Fill with" column (the admin's own names) > switch it on. Send yourself a test first.

---

### 1. Order confirmed (`ORDER_CONFIRMED`)

Name: `onwei_order_confirmed`

```
Hi {{1}}, thanks for your order with Onwei.

Order: {{2}}
Items: {{3}}
Total paid: {{4}}

We'll message you again when it ships.
```

| Variable     | Fill with                                               | Sample                  |
| ------------ | ------------------------------------------------------- | ----------------------- |
| {{1}}        | First name                                              | Riya                    |
| {{2}}        | Order number (also the end of a View order button link) | ONW1021                 |
| {{3}}        | What they ordered                                       | OnWei Flow Hot-shot x 1 |
| {{4}}        | Order total                                             | ₹4,150                  |
| Button {{1}} | Order number (also the end of a View order button link) | ONW1021                 |

### 2. Pre-order confirmed (`PREORDER_CONFIRMED`)

Name: `onwei_preorder_confirmed`

```
Hi {{1}}, your Onwei pre-order is confirmed.

Order: {{2}}
Items: {{3}}
Total paid: {{4}}
Expected to ship from: {{5}}

We'll message you again when it ships.
```

| Variable     | Fill with                                               | Sample                     |
| ------------ | ------------------------------------------------------- | -------------------------- |
| {{1}}        | First name                                              | Riya                       |
| {{2}}        | Order number (also the end of a View order button link) | ONW1021                    |
| {{3}}        | What they ordered                                       | OnWei Reset Spin-nacle x 1 |
| {{4}}        | Order total                                             | ₹11,865                    |
| {{5}}        | Pre-order ships from (date)                             | 15 January 2027            |
| Button {{1}} | Order number (also the end of a View order button link) | ONW1021                    |

### 3. Shipped (`ORDER_SHIPPED`)

Name: `onwei_order_shipped`

```
Hi {{1}}, your Onwei order {{2}} has shipped.

Courier: {{3}}

You can track it from your order page.
```

| Variable     | Fill with                                               | Sample    |
| ------------ | ------------------------------------------------------- | --------- |
| {{1}}        | First name                                              | Riya      |
| {{2}}        | Order number (also the end of a View order button link) | ONW1021   |
| {{3}}        | Courier                                                 | Delhivery |
| Button {{1}} | Order number (also the end of a View order button link) | ONW1021   |

### 4. Out for delivery (`ORDER_OUT_FOR_DELIVERY`)

Name: `onwei_out_for_delivery`

```
Hi {{1}}, your Onwei order {{2}} is out for delivery today.

Please keep your phone close so the courier can reach you.
```

| Variable     | Fill with                                               | Sample  |
| ------------ | ------------------------------------------------------- | ------- |
| {{1}}        | First name                                              | Riya    |
| {{2}}        | Order number (also the end of a View order button link) | ONW1021 |
| Button {{1}} | Order number (also the end of a View order button link) | ONW1021 |

Part payment and cash on delivery (2026-12-16): every order message can also fill "Cash to pay on delivery" (`cashDue`,
₹0 when paid online). To use it, add a line such as "Please keep {{3}} ready for the courier." to a new version of this
template (and of Order confirmed) and submit it to Gupshup.

### 5. Delivered (`ORDER_DELIVERED`)

Name: `onwei_order_delivered`

```
Hi {{1}}, your Onwei order {{2}} has been delivered.

If anything is wrong with it, write to support@onwei.in within 10 days.
```

| Variable     | Fill with                                               | Sample  |
| ------------ | ------------------------------------------------------- | ------- |
| {{1}}        | First name                                              | Riya    |
| {{2}}        | Order number (also the end of a View order button link) | ONW1021 |
| Button {{1}} | Order number (also the end of a View order button link) | ONW1021 |

### 6. Cancelled (`ORDER_CANCELLED`)

Name: `onwei_order_cancelled`

```
Hi {{1}}, your Onwei order {{2}} has been cancelled.

If you paid online, the refund goes back to your original payment method in 5 to 7 working days. We've emailed you the details.
```

| Variable     | Fill with                                               | Sample  |
| ------------ | ------------------------------------------------------- | ------- |
| {{1}}        | First name                                              | Riya    |
| {{2}}        | Order number (also the end of a View order button link) | ONW1021 |
| Button {{1}} | Order number (also the end of a View order button link) | ONW1021 |

### 7. Refunded (`ORDER_REFUNDED`)

Name: `onwei_order_refunded`

```
Hi {{1}}, we've refunded {{2}} for your Onwei order {{3}}.

It goes back to your original payment method. Your bank may take 5 to 7 working days to show it.
```

| Variable     | Fill with                                               | Sample  |
| ------------ | ------------------------------------------------------- | ------- |
| {{1}}        | First name                                              | Riya    |
| {{2}}        | Refund amount                                           | ₹4,150  |
| {{3}}        | Order number (also the end of a View order button link) | ONW1021 |
| Button {{1}} | Order number (also the end of a View order button link) | ONW1021 |

---

### 8. Finish your order (`CHECKOUT_REMINDER`), added 2026-12-16

Staff send this from an unpaid checkout (Orders > Unpaid checkouts > open the order > Remind on WhatsApp). It goes only
to Insiders and shoppers who ticked "Send me offers and news on WhatsApp", at most once a day per shopper.

- Category: **Marketing** (Meta files cart reminders under Marketing; submitting it as Utility gets it moved or
  rejected). Language: English.
- Button: type **Visit website**, text `Finish my order`, static URL
  `https://www.onwei.in/checkout?utm_source=whatsapp&utm_medium=message&utm_campaign=finish_order` (owner, 2026-12-19).
  Their bag is saved to their account: signed in, checkout opens with it; otherwise they sign in with a code and it
  appears. The link tags make orders from this message show as "WhatsApp message" in admin Orders (Source). Add
  Gupshup's **Stop promotions** button too.

Name: `onwei_finish_order`

```
Hi {{1}}, your {{2}} is still waiting in your Onwei bag.

Pick up where you left off and finish your order in a minute: {{3}}

Questions? Just reply here.
```

| Variable | Fill with                               | Sample                        |
| -------- | --------------------------------------- | ----------------------------- |
| {{1}}    | First name                              | Riya                          |
| {{2}}    | What they ordered                       | OnWei Flow Pose-itive x 1     |
| {{3}}    | Checkout link (their bag, ready to pay) | https://www.onwei.in/checkout |
