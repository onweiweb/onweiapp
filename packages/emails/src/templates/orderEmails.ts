import { DEFAULT_SITE_URL, escapeHtml, firstNameOf } from "./layout";
import type { RenderedEmail } from "./otpEmail";

// Order confirmation (customer) and new-order alert (staff). Transactional,
// so no unsubscribe link; a real reply-to goes to the team.

const NAVY = "#161845";
const BEIGE = "#eae8d6";
const GREEN = "#eded86";
const HEADING_FONT = "'Helvetica Neue',Helvetica,Arial,sans-serif";
const BODY_FONT = "'IBM Plex Mono','Courier New',Courier,monospace";

export interface OrderEmailInput {
  name: string | null;
  orderNumber: string;
  paymentMethod: "RAZORPAY" | "COD";
  items: {
    name: string;
    variant: string;
    quantity: number;
    total: number;
    /** A free line (gift, mystery box): shown as "Free". */
    free?: boolean;
  }[];
  subtotal: number;
  discounts: { label: string; amount: number }[];
  shippingFee: number;
  codFee: number;
  total: number;
  /** Part payment: the advance paid online (paise). Missing or 0 otherwise. */
  codAdvance?: number;
  address: {
    fullName: string;
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    postalCode: string;
  } | null;
  siteUrl?: string;
}

function rupees(paise: number): string {
  const hide = paise % 100 === 0;
  return `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: hide ? 0 : 2, maximumFractionDigits: hide ? 0 : 2 })}`;
}

/** The closing money lines: what was paid and what's left for the door. */
function totalLines(input: OrderEmailInput): [string, string, boolean][] {
  const advance = input.codAdvance ?? 0;
  if (input.paymentMethod === "COD" && advance > 0)
    return [
      ["Total", rupees(input.total), false],
      ["Paid online", rupees(advance), false],
      ["To pay on delivery", rupees(Math.max(0, input.total - advance)), true],
    ];
  return [
    [
      input.paymentMethod === "COD" ? "To pay on delivery" : "Total paid",
      rupees(input.total),
      true,
    ],
  ];
}

function rows(input: OrderEmailInput): string {
  const cell = `font-family:${BODY_FONT};font-size:14px;color:${NAVY};padding:6px 0;`;
  const line = (label: string, value: string, bold = false) =>
    `<tr><td style="${cell}${bold ? "font-weight:700;" : ""}">${escapeHtml(label)}</td><td align="right" style="${cell}${bold ? "font-weight:700;" : ""}">${escapeHtml(value)}</td></tr>`;
  return [
    ...input.items.map((item) =>
      line(
        `${item.name}${item.variant ? ` (${item.variant})` : ""} × ${item.quantity}`,
        item.free ? "Free" : rupees(item.total),
      ),
    ),
    line("Subtotal", rupees(input.subtotal)),
    ...input.discounts
      .filter((d) => d.amount > 0)
      .map((d) => line(d.label, `−${rupees(d.amount)}`)),
    line(
      "Shipping",
      input.shippingFee === 0 ? "Free" : rupees(input.shippingFee),
    ),
    ...(input.codFee > 0
      ? [line("Cash on delivery fee", rupees(input.codFee))]
      : []),
    ...totalLines(input).map(([label, value, bold]) =>
      line(label, value, bold),
    ),
  ].join("");
}

export function renderOrderConfirmationEmail(
  input: OrderEmailInput,
): RenderedEmail {
  const siteUrl = input.siteUrl ?? DEFAULT_SITE_URL;
  const first = firstNameOf(input.name ?? input.address?.fullName);
  const subject = `Your Onwei order #${input.orderNumber} is confirmed`;
  const trackUrl = `${siteUrl}/account/orders/${input.orderNumber}`;
  const a = input.address;
  const addressHtml = a
    ? `${escapeHtml(a.fullName)}<br>${escapeHtml(a.line1)}${a.line2 ? `, ${escapeHtml(a.line2)}` : ""}<br>${escapeHtml(a.city)}, ${escapeHtml(a.state)} ${escapeHtml(a.postalCode)}`
    : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${BEIGE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BEIGE};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${GREEN};border-radius:28px;">
<tr><td style="padding:32px 28px 8px;">
<img src="${siteUrl}/images/email/onwei-logo.png" width="110" alt="Onwei" style="display:block;border:0;height:auto;">
</td></tr>
<tr><td style="padding:16px 28px 0;">
<p style="margin:0 0 8px;font-family:${BODY_FONT};font-size:13px;color:${NAVY};">Order #${escapeHtml(input.orderNumber)}</p>
<h1 style="margin:0 0 14px;font-family:${HEADING_FONT};font-size:30px;line-height:1.05;font-weight:800;text-transform:uppercase;color:${NAVY};">${first ? `Thanks, ${escapeHtml(first)}!` : "Thank you!"}<br>You're all set.</h1>
<p style="margin:0 0 20px;font-family:${BODY_FONT};font-size:14px;line-height:1.6;color:${NAVY};">We're packing your order now and you'll get tracking details as soon as it ships.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid ${NAVY};border-radius:18px;"><tr><td style="padding:16px 18px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows(input)}</table>
</td></tr></table>
${addressHtml ? `<p style="margin:20px 0 4px;font-family:${BODY_FONT};font-size:11px;text-transform:uppercase;letter-spacing:1px;color:${NAVY};">Shipping to</p><p style="margin:0;font-family:${BODY_FONT};font-size:14px;line-height:1.5;color:${NAVY};">${addressHtml}</p>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;"><tr><td style="background:${NAVY};border-radius:30px;"><a href="${escapeHtml(trackUrl)}" style="display:inline-block;padding:14px 28px;font-family:${HEADING_FONT};font-size:15px;font-weight:700;text-transform:uppercase;color:${BEIGE};text-decoration:none;">Track your order</a></td></tr></table>
<p style="margin:0 0 28px;font-family:${BODY_FONT};font-size:12px;line-height:1.5;color:${NAVY};">Questions? Just reply to this email. Prices include GST.</p>
</td></tr></table>
</td></tr></table></body></html>`;
  const text = [
    first ? `Thanks, ${first}! You're all set.` : "Thank you! You're all set.",
    `Order #${input.orderNumber}`,
    "",
    ...input.items.map(
      (i) =>
        `${i.name}${i.variant ? ` (${i.variant})` : ""} x ${i.quantity}: ${rupees(i.total)}`,
    ),
    `Subtotal: ${rupees(input.subtotal)}`,
    ...input.discounts
      .filter((d) => d.amount > 0)
      .map((d) => `${d.label}: -${rupees(d.amount)}`),
    `Shipping: ${input.shippingFee === 0 ? "Free" : rupees(input.shippingFee)}`,
    ...(input.codFee > 0
      ? [`Cash on delivery fee: ${rupees(input.codFee)}`]
      : []),
    ...totalLines(input).map(([label, value]) => `${label}: ${value}`),
    "",
    `Track your order: ${trackUrl}`,
    "Questions? Just reply to this email.",
  ].join("\n");
  return { subject, html, text };
}

/**
 * The staff alert for a new order (owner, 2026-12-10): the same look as the
 * customer confirmation, with who ordered, what, where it goes, and a button
 * straight to the order in admin.
 */
export function renderNewOrderAlertEmail(
  input: OrderEmailInput & {
    adminUrl: string;
    contact: { email: string | null; phone: string | null };
    isPreorder?: boolean;
  },
): RenderedEmail {
  const siteUrl = input.siteUrl ?? DEFAULT_SITE_URL;
  const paid =
    input.paymentMethod !== "COD"
      ? "paid online"
      : (input.codAdvance ?? 0) > 0
        ? "part payment"
        : "cash on delivery";
  const subject = `New order #${input.orderNumber}: ${rupees(input.total)} (${paid})`;
  const a = input.address;
  const addressHtml = a
    ? `${escapeHtml(a.fullName)}<br>${escapeHtml(a.line1)}${a.line2 ? `, ${escapeHtml(a.line2)}` : ""}<br>${escapeHtml(a.city)}, ${escapeHtml(a.state)} ${escapeHtml(a.postalCode)}`
    : "";
  const who = [
    input.name ?? a?.fullName ?? null,
    input.contact.email,
    input.contact.phone,
  ].filter((v): v is string => Boolean(v));
  const label = `font-family:${BODY_FONT};font-size:11px;text-transform:uppercase;letter-spacing:1px;color:${NAVY};`;
  const value = `font-family:${BODY_FONT};font-size:14px;line-height:1.5;color:${NAVY};`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${BEIGE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BEIGE};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${GREEN};border-radius:28px;">
<tr><td style="padding:32px 28px 8px;">
<img src="${siteUrl}/images/email/onwei-logo.png" width="110" alt="Onwei" style="display:block;border:0;height:auto;">
</td></tr>
<tr><td style="padding:16px 28px 0;">
<p style="margin:0 0 8px;font-family:${BODY_FONT};font-size:13px;color:${NAVY};">${input.isPreorder ? `<span style="display:inline-block;padding:2px 10px;border-radius:20px;background:${NAVY};color:${BEIGE};font-size:11px;text-transform:uppercase;letter-spacing:1px;">Pre-order</span> ` : ""}${escapeHtml(paid)}</p>
<h1 style="margin:0 0 18px;font-family:${HEADING_FONT};font-size:30px;line-height:1.05;font-weight:800;text-transform:uppercase;color:${NAVY};">New order #${escapeHtml(input.orderNumber)}<br>${escapeHtml(rupees(input.total))}</h1>
${who.length ? `<p style="margin:0 0 4px;${label}">Customer</p><p style="margin:0 0 16px;${value}">${who.map(escapeHtml).join("<br>")}</p>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid ${NAVY};border-radius:18px;"><tr><td style="padding:16px 18px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows(input)}</table>
</td></tr></table>
${addressHtml ? `<p style="margin:20px 0 4px;${label}">Ship to</p><p style="margin:0;${value}">${addressHtml}</p>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 28px;"><tr><td style="background:${NAVY};border-radius:30px;"><a href="${escapeHtml(input.adminUrl)}" style="display:inline-block;padding:14px 28px;font-family:${HEADING_FONT};font-size:15px;font-weight:700;text-transform:uppercase;color:${BEIGE};text-decoration:none;">View order #${escapeHtml(input.orderNumber)}</a></td></tr></table>
</td></tr></table>
</td></tr></table></body></html>`;
  const text = [
    subject,
    "",
    ...(who.length ? ["Customer:", ...who, ""] : []),
    ...input.items.map(
      (i) =>
        `${i.name}${i.variant ? ` (${i.variant})` : ""} x ${i.quantity}: ${i.free ? "Free" : rupees(i.total)}`,
    ),
    `Total: ${rupees(input.total)}`,
    "",
    ...(a
      ? [
          "Ship to:",
          a.fullName,
          `${a.line1}${a.line2 ? `, ${a.line2}` : ""}`,
          `${a.city}, ${a.state} ${a.postalCode}`,
          "",
        ]
      : []),
    `View order #${input.orderNumber}: ${input.adminUrl}`,
  ].join("\n");
  return { subject, html, text };
}

/**
 * Staff alert: an order needs someone to look at it (a payment that came
 * late or twice, a refund that failed, a pay-again link that needs checking).
 * Owner, 2026-12-10: these used to be only a note on the order page.
 */
export function renderOrderAttentionAlertEmail(input: {
  orderNumber: string;
  note: string;
  adminUrl: string;
}): RenderedEmail {
  const subject = `Check order #${input.orderNumber}: ${input.note.slice(0, 80)}`;
  const text = [
    `Order #${input.orderNumber} needs a look.`,
    "",
    input.note,
    "",
    `Open it: ${input.adminUrl}`,
  ].join("\n");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:${BEIGE};font-family:${BODY_FONT};color:${NAVY};">
<h1 style="font-family:${HEADING_FONT};font-size:24px;text-transform:uppercase;margin:0 0 12px;">Order #${escapeHtml(input.orderNumber)} needs a look</h1>
<p style="font-size:14px;line-height:1.6;margin:0 0 16px;">${escapeHtml(input.note)}</p>
<p style="margin:0;"><a href="${escapeHtml(input.adminUrl)}" style="display:inline-block;padding:12px 24px;background:${NAVY};color:${BEIGE};border-radius:30px;text-decoration:none;font-family:${HEADING_FONT};font-weight:700;text-transform:uppercase;">Open order #${escapeHtml(input.orderNumber)}</a></p>
</body></html>`;
  return { subject, html, text };
}

/** Staff alert when a customer cancels their own order (owner, 2026-12-10). */
export function renderCustomerCancelledAlertEmail(input: {
  orderNumber: string;
  total: number;
  reason: string | null;
  refunded: boolean;
  refundProblem?: string | null;
  adminUrl: string;
  siteUrl?: string;
}): RenderedEmail {
  const siteUrl = input.siteUrl ?? DEFAULT_SITE_URL;
  const subject = `Order #${input.orderNumber} cancelled by the customer`;
  const refundLine = input.refunded
    ? `Refunded ${rupees(input.total)} automatically.`
    : input.refundProblem
      ? `The refund didn't go through (${input.refundProblem}). Refund it from the order page.`
      : "Nothing to refund (not paid online).";
  const p = `margin:0 0 12px;font-family:${BODY_FONT};font-size:14px;line-height:1.5;color:${NAVY};`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${BEIGE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BEIGE};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${GREEN};border-radius:28px;">
<tr><td style="padding:32px 28px 8px;"><img src="${siteUrl}/images/email/onwei-logo.png" width="110" alt="Onwei" style="display:block;border:0;height:auto;"></td></tr>
<tr><td style="padding:16px 28px 0;">
<h1 style="margin:0 0 16px;font-family:${HEADING_FONT};font-size:28px;line-height:1.05;font-weight:800;text-transform:uppercase;color:${NAVY};">Order #${escapeHtml(input.orderNumber)} cancelled</h1>
<p style="${p}">The customer cancelled it themselves before it shipped. Stock is back on the shelf.</p>
<p style="${p}">${escapeHtml(refundLine)}</p>
${input.reason ? `<p style="${p}"><strong>Their reason:</strong> ${escapeHtml(input.reason)}</p>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 28px;"><tr><td style="background:${NAVY};border-radius:30px;"><a href="${escapeHtml(input.adminUrl)}" style="display:inline-block;padding:14px 28px;font-family:${HEADING_FONT};font-size:15px;font-weight:700;text-transform:uppercase;color:${BEIGE};text-decoration:none;">View order #${escapeHtml(input.orderNumber)}</a></td></tr></table>
</td></tr></table>
</td></tr></table></body></html>`;
  const text = [
    subject,
    "The customer cancelled it themselves before it shipped. Stock is back on the shelf.",
    refundLine,
    ...(input.reason ? [`Their reason: ${input.reason}`] : []),
    `View order: ${input.adminUrl}`,
  ].join("\n");
  return { subject, html, text };
}

/**
 * To the customer when their order is cancelled, by them or by staff (owner,
 * 2026-12-10). Says whether money is coming back.
 */
export function renderOrderCancelledEmail(input: {
  name: string | null;
  orderNumber: string;
  byCustomer: boolean;
  /** Paise refunded online; 0 when nothing was charged online. */
  refundAmount: number;
  refunded: boolean;
  paidOnline: boolean;
  siteUrl?: string;
}): RenderedEmail {
  const siteUrl = input.siteUrl ?? DEFAULT_SITE_URL;
  const first = firstNameOf(input.name);
  const subject = `Your Onwei order #${input.orderNumber} is cancelled`;
  const orderUrl = `${siteUrl}/account/orders/${input.orderNumber}`;
  const lead = input.byCustomer
    ? "As you asked, we've cancelled your order."
    : "We've had to cancel your order. Sorry about that.";
  const money = input.refunded
    ? `We've refunded ${rupees(input.refundAmount)} to the card or UPI you paid with. It usually shows up in 5 to 7 working days.`
    : input.paidOnline
      ? "Your refund is being sorted and we'll email you as soon as it's on its way."
      : "Nothing was charged, so there's nothing to refund.";
  const p = `margin:0 0 14px;font-family:${BODY_FONT};font-size:14px;line-height:1.6;color:${NAVY};`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${BEIGE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BEIGE};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${GREEN};border-radius:28px;">
<tr><td style="padding:32px 28px 8px;"><img src="${siteUrl}/images/email/onwei-logo.png" width="110" alt="Onwei" style="display:block;border:0;height:auto;"></td></tr>
<tr><td style="padding:16px 28px 0;">
<p style="margin:0 0 8px;font-family:${BODY_FONT};font-size:13px;color:${NAVY};">Order #${escapeHtml(input.orderNumber)}</p>
<h1 style="margin:0 0 16px;font-family:${HEADING_FONT};font-size:30px;line-height:1.05;font-weight:800;text-transform:uppercase;color:${NAVY};">${first ? `${escapeHtml(first)}, your` : "Your"} order<br>is cancelled</h1>
<p style="${p}">${escapeHtml(lead)}</p>
<p style="${p}">${escapeHtml(money)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;"><tr><td style="background:${NAVY};border-radius:30px;"><a href="${escapeHtml(orderUrl)}" style="display:inline-block;padding:14px 28px;font-family:${HEADING_FONT};font-size:15px;font-weight:700;text-transform:uppercase;color:${BEIGE};text-decoration:none;">View your order</a></td></tr></table>
<p style="margin:0 0 28px;font-family:${BODY_FONT};font-size:12px;line-height:1.5;color:${NAVY};">Questions? Just reply to this email.</p>
</td></tr></table>
</td></tr></table></body></html>`;
  const text = [
    first ? `${first}, your order is cancelled.` : "Your order is cancelled.",
    `Order #${input.orderNumber}`,
    "",
    lead,
    money,
    "",
    `View your order: ${orderUrl}`,
    "Questions? Just reply to this email.",
  ].join("\n");
  return { subject, html, text };
}

export interface OrderDeliveryEmailInput {
  name: string | null;
  orderNumber: string;
  paymentMethod: "RAZORPAY" | "COD";
  /** Paise still to pay on delivery (cash on delivery). */
  amountDue: number;
  courierName: string | null;
  trackingNumber: string | null;
  /** The courier's tracking page, when there is one. */
  trackingUrl: string | null;
  /** Days to start a return, for the delivered email. */
  returnWindowDays?: number;
  siteUrl?: string;
}

/** Same frame as the order confirmation: logo, heading, body, button. */
function deliveryEmailHtml(input: {
  subject: string;
  siteUrl: string;
  orderNumber: string;
  heading: string;
  body: string;
  button: { label: string; url: string };
  footnote: string;
}): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.subject)}</title></head>
<body style="margin:0;padding:0;background:${BEIGE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BEIGE};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${GREEN};border-radius:28px;">
<tr><td style="padding:32px 28px 8px;">
<img src="${input.siteUrl}/images/email/onwei-logo.png" width="110" alt="Onwei" style="display:block;border:0;height:auto;">
</td></tr>
<tr><td style="padding:16px 28px 0;">
<p style="margin:0 0 8px;font-family:${BODY_FONT};font-size:13px;color:${NAVY};">Order #${escapeHtml(input.orderNumber)}</p>
<h1 style="margin:0 0 14px;font-family:${HEADING_FONT};font-size:30px;line-height:1.05;font-weight:800;text-transform:uppercase;color:${NAVY};">${input.heading}</h1>
${input.body}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;"><tr><td style="background:${NAVY};border-radius:30px;"><a href="${escapeHtml(input.button.url)}" style="display:inline-block;padding:14px 28px;font-family:${HEADING_FONT};font-size:15px;font-weight:700;text-transform:uppercase;color:${BEIGE};text-decoration:none;">${escapeHtml(input.button.label)}</a></td></tr></table>
<p style="margin:0 0 28px;font-family:${BODY_FONT};font-size:12px;line-height:1.5;color:${NAVY};">${input.footnote}</p>
</td></tr></table>
</td></tr></table></body></html>`;
}

const para = (text: string) =>
  `<p style="margin:0 0 14px;font-family:${BODY_FONT};font-size:14px;line-height:1.6;color:${NAVY};">${text}</p>`;

export function renderOrderShippedEmail(
  input: OrderDeliveryEmailInput,
): RenderedEmail {
  const siteUrl = input.siteUrl ?? DEFAULT_SITE_URL;
  const first = firstNameOf(input.name);
  const subject = `Your Onwei order #${input.orderNumber} is on its way`;
  const orderUrl = `${siteUrl}/account/orders/${input.orderNumber}`;
  const trackUrl = input.trackingUrl ?? orderUrl;
  const courier =
    input.courierName && input.trackingNumber
      ? `It's with ${escapeHtml(input.courierName)}, tracking number <strong>${escapeHtml(input.trackingNumber)}</strong>.`
      : "It's with the courier now.";
  const cod =
    input.paymentMethod === "COD" && input.amountDue > 0
      ? `Please keep ${rupees(input.amountDue)} ready (cash or UPI) for the delivery.`
      : "";
  const html = deliveryEmailHtml({
    subject,
    siteUrl,
    orderNumber: input.orderNumber,
    heading: `${first ? `${escapeHtml(first)}, your` : "Your"} order<br>is on its way.`,
    body:
      para(`${courier} Most orders arrive in 3 to 5 working days.`) +
      (cod ? para(cod) : ""),
    button: { label: "Track your order", url: trackUrl },
    footnote: "Questions? Just reply to this email.",
  });
  const text = [
    `${first ? `${first}, your` : "Your"} Onwei order #${input.orderNumber} is on its way.`,
    input.courierName && input.trackingNumber
      ? `Courier: ${input.courierName}, tracking number ${input.trackingNumber}.`
      : "It's with the courier now.",
    "Most orders arrive in 3 to 5 working days.",
    ...(cod ? [cod] : []),
    "",
    `Track your order: ${trackUrl}`,
    "Questions? Just reply to this email.",
  ].join("\n");
  return { subject, html, text };
}

export function renderOrderDeliveredEmail(
  input: OrderDeliveryEmailInput,
): RenderedEmail {
  const siteUrl = input.siteUrl ?? DEFAULT_SITE_URL;
  const first = firstNameOf(input.name);
  const subject = `Your Onwei order #${input.orderNumber} has been delivered`;
  const orderUrl = `${siteUrl}/account/orders/${input.orderNumber}`;
  const days = input.returnWindowDays ?? 0;
  const returns =
    days > 0
      ? `Something not right? You can start a return from your order page within ${days} ${days === 1 ? "day" : "days"}.`
      : "";
  const html = deliveryEmailHtml({
    subject,
    siteUrl,
    orderNumber: input.orderNumber,
    heading: `${first ? `${escapeHtml(first)}, it's` : "It's"} here!`,
    body:
      para("Your order has been delivered. We hope you love it.") +
      (returns ? para(returns) : ""),
    button: { label: "View your order", url: orderUrl },
    footnote:
      "Didn't get it? Reply to this email straight away and we'll sort it out.",
  });
  const text = [
    `${first ? `${first}, your` : "Your"} Onwei order #${input.orderNumber} has been delivered.`,
    "We hope you love it.",
    ...(returns ? [returns] : []),
    "",
    `View your order: ${orderUrl}`,
    "Didn't get it? Reply to this email straight away and we'll sort it out.",
  ].join("\n");
  return { subject, html, text };
}

export interface InvoiceEmailInput {
  name: string | null;
  orderNumber: string;
  /** e.g. ONW/2627/00001. */
  number: string;
  creditNote: boolean;
  /** Rupees. */
  total: number;
  siteUrl?: string;
}

/** The invoice (or credit note) for an order, with the PDF attached by the caller. */
export function renderInvoiceEmail(input: InvoiceEmailInput): RenderedEmail {
  const siteUrl = input.siteUrl ?? DEFAULT_SITE_URL;
  const first = firstNameOf(input.name);
  const what = input.creditNote ? "credit note" : "invoice";
  const subject = `Your ${what} for Onwei order #${input.orderNumber}`;
  const orderUrl = `${siteUrl}/account/orders/${input.orderNumber}`;
  const amount = rupees(Math.round(input.total * 100));
  const line = input.creditNote
    ? `Here's credit note ${input.number} for the ${amount} we refunded on your order. It's attached as a PDF.`
    : `Here's invoice ${input.number} for your order (${amount}, GST included). It's attached as a PDF.`;
  const html = deliveryEmailHtml({
    subject,
    siteUrl,
    orderNumber: input.orderNumber,
    heading: `${first ? `${escapeHtml(first)}, your` : "Your"} ${what}`,
    body:
      para(escapeHtml(line)) +
      para("You can also download it any time from your order page."),
    button: { label: "View your order", url: orderUrl },
    footnote: "Questions about it? Reply to this email.",
  });
  const text = [
    `${first ? `${first}, here's` : "Here's"} the ${what} for your Onwei order #${input.orderNumber}.`,
    line,
    "",
    `View your order: ${orderUrl}`,
  ].join("\n");
  return { subject, html, text };
}

export interface RefundEmailInput {
  name: string | null;
  orderNumber: string;
  /** Paise. */
  amount: number;
  /** ONLINE: back to the card or UPI paid with. UPI: sent by us to a UPI id. */
  method: "ONLINE" | "UPI";
  /** UPI id for a cash on delivery refund (shown partly hidden). */
  upiId?: string | null;
  /** What it is for, e.g. "your return" or "your cancelled order". */
  reason: string;
  siteUrl?: string;
}

/** "ab***@okaxis": enough to recognise, not enough to copy. */
export function maskUpi(upi: string): string {
  const [user = "", bank] = upi.split("@");
  const shown = user.slice(0, 2);
  return `${shown}${"*".repeat(Math.max(3, user.length - 2))}${bank ? `@${bank}` : ""}`;
}

export function renderRefundEmail(input: RefundEmailInput): RenderedEmail {
  const siteUrl = input.siteUrl ?? DEFAULT_SITE_URL;
  const first = firstNameOf(input.name);
  const amount = rupees(input.amount);
  const subject = `Your refund of ${amount} for Onwei order #${input.orderNumber}`;
  const orderUrl = `${siteUrl}/account/orders/${input.orderNumber}`;
  const where =
    input.method === "ONLINE"
      ? "It goes back to the card, UPI or bank account you paid with. Banks usually show it within 5 to 7 working days."
      : input.upiId
        ? `We've sent it to your UPI id ${maskUpi(input.upiId)}. It should already be in your account.`
        : "We've paid it back to you directly.";
  const html = deliveryEmailHtml({
    subject,
    siteUrl,
    orderNumber: input.orderNumber,
    heading: `${first ? `${escapeHtml(first)}, your` : "Your"} refund<br>is on its way.`,
    body:
      para(
        `We've refunded <strong>${escapeHtml(amount)}</strong> for ${escapeHtml(input.reason)}.`,
      ) + para(escapeHtml(where)),
    button: { label: "View your order", url: orderUrl },
    footnote:
      "Don't see it after a week? Reply to this email and we'll check it for you.",
  });
  const text = [
    `${first ? `${first}, we've` : "We've"} refunded ${amount} for ${input.reason} (Onwei order #${input.orderNumber}).`,
    where,
    "",
    `View your order: ${orderUrl}`,
    "Don't see it after a week? Reply to this email and we'll check it for you.",
  ].join("\n");
  return { subject, html, text };
}
