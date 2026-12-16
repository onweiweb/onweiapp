import { DEFAULT_SITE_URL, escapeHtml, firstNameOf } from "./layout";
import type { RenderedEmail } from "./otpEmail";

// Pre-order confirmation: paid in full (or the rest on delivery), ships with its gifts around the
// expected date. Transactional, so no unsubscribe link.

const NAVY = "#161845";
const BEIGE = "#eae8d6";
const GREEN = "#eded86";
const HEADING_FONT = "'Helvetica Neue',Helvetica,Arial,sans-serif";
const BODY_FONT = "'IBM Plex Mono','Courier New',Courier,monospace";

export function rupeesText(paise: number): string {
  const whole = paise % 100 === 0;
  return `₹${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  })}`;
}

export interface Shell {
  subject: string;
  kicker: string;
  heading: string;
  paragraphs: string[];
  rows?: { label: string; value: string; bold?: boolean }[];
  button?: { label: string; url: string };
  siteUrl: string;
}

export function shell(input: Shell): string {
  const cell = `font-family:${BODY_FONT};font-size:14px;color:${NAVY};padding:6px 0;`;
  const rows = input.rows?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid ${NAVY};border-radius:18px;margin:0 0 20px;"><tr><td style="padding:16px 18px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${input.rows
        .map(
          (r) =>
            `<tr><td style="${cell}${r.bold ? "font-weight:700;" : ""}">${escapeHtml(r.label)}</td><td align="right" style="${cell}${r.bold ? "font-weight:700;" : ""}">${escapeHtml(r.value)}</td></tr>`,
        )
        .join("")}</table></td></tr></table>`
    : "";
  const button = input.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px;"><tr><td style="background:${NAVY};border-radius:30px;"><a href="${escapeHtml(input.button.url)}" style="display:inline-block;padding:14px 28px;font-family:${HEADING_FONT};font-size:15px;font-weight:700;text-transform:uppercase;color:${BEIGE};text-decoration:none;">${escapeHtml(input.button.label)}</a></td></tr></table>`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.subject)}</title></head>
<body style="margin:0;padding:0;background:${BEIGE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BEIGE};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${GREEN};border-radius:28px;">
<tr><td style="padding:32px 28px 8px;"><img src="${input.siteUrl}/images/email/onwei-logo.png" width="110" alt="Onwei" style="display:block;border:0;height:auto;"></td></tr>
<tr><td style="padding:16px 28px 0;">
<p style="margin:0 0 8px;font-family:${BODY_FONT};font-size:13px;color:${NAVY};">${escapeHtml(input.kicker)}</p>
<h1 style="margin:0 0 14px;font-family:${HEADING_FONT};font-size:30px;line-height:1.05;font-weight:800;text-transform:uppercase;color:${NAVY};">${input.heading}</h1>
${input.paragraphs.map((p) => `<p style="margin:0 0 16px;font-family:${BODY_FONT};font-size:14px;line-height:1.6;color:${NAVY};">${escapeHtml(p)}</p>`).join("")}
${rows}${button}
<p style="margin:0 0 28px;font-family:${BODY_FONT};font-size:12px;line-height:1.5;color:${NAVY};">Questions? Just reply to this email. Prices include GST.</p>
</td></tr></table></td></tr></table></body></html>`;
}

export function textOf(input: Shell): string {
  return [
    input.heading.replace(/<br>/g, " "),
    input.kicker,
    "",
    ...input.paragraphs,
    "",
    ...(input.rows ?? []).map((r) => `${r.label}: ${r.value}`),
    ...(input.button ? ["", `${input.button.label}: ${input.button.url}`] : []),
    "",
    "Questions? Just reply to this email.",
  ].join("\n");
}

export interface PreorderEmailInput {
  name: string | null;
  orderNumber: string;
  /** Paid items, e.g. "Rally Pro (M)", with their total after discounts. */
  items: { label: string; quantity: number; total: number }[];
  tierLabel: string | null;
  gifts: string[];
  /** Paise, the order total. */
  total: number;
  /**
   * Cash on delivery or part payment: paise to pay at the door (missing or
   * 0 when paid in full online). The rest was paid online.
   */
  payOnDelivery?: number;
  expectedShipDate: string | null;
  siteUrl?: string;
}

function itemRows(input: PreorderEmailInput) {
  return input.items.map((item) => ({
    label: `${item.label} × ${item.quantity}`,
    value: rupeesText(item.total),
  }));
}

export function renderPreorderConfirmedEmail(
  input: PreorderEmailInput,
): RenderedEmail {
  const siteUrl = input.siteUrl ?? DEFAULT_SITE_URL;
  const first = firstNameOf(input.name);
  const subject = `Your Onwei pre-order #${input.orderNumber} is confirmed`;
  const due = Math.max(0, input.payOnDelivery ?? 0);
  const parts: Shell = {
    subject,
    siteUrl,
    kicker: `Pre-order #${input.orderNumber}`,
    heading: `${first ? `Thanks, ${escapeHtml(first)}!` : "Thank you!"}<br>Your pre-order is in.`,
    paragraphs: [
      due > 0
        ? `It's confirmed${input.tierLabel ? ` at the ${input.tierLabel} price` : ""}. Pay ${rupeesText(due)} in cash or UPI when it arrives. We'll pack it with its gifts and send it as soon as it's ready.`
        : `It's paid in full${input.tierLabel ? ` at the ${input.tierLabel} price` : ""}. We'll pack it with its gifts and send it as soon as it's ready.`,
      ...(input.expectedShipDate
        ? [`Expected to ship around ${input.expectedShipDate}.`]
        : []),
    ],
    rows: [
      ...itemRows(input),
      ...input.gifts.map((g) => ({ label: g, value: "Free" })),
      ...(due > 0
        ? [
            { label: "Total", value: rupeesText(input.total) },
            ...(input.total - due > 0
              ? [{ label: "Paid online", value: rupeesText(input.total - due) }]
              : []),
            { label: "To pay on delivery", value: rupeesText(due), bold: true },
          ]
        : [{ label: "Paid", value: rupeesText(input.total), bold: true }]),
    ],
    button: {
      label: "See your pre-order",
      url: `${siteUrl}/account/orders/${input.orderNumber}`,
    },
  };
  return { subject, html: shell(parts), text: textOf(parts) };
}
