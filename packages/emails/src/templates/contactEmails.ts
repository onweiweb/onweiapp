import { escapeHtml } from "./layout";
import type { RenderedEmail } from "./otpEmail";

const NAVY = "#161845";
const BODY_FONT = "'IBM Plex Mono','Courier New',Courier,monospace";

export interface ContactAlertInput {
  fullName: string;
  email: string;
  phone: string | null;
  message: string;
  /** Admin Messages page. */
  adminUrl: string;
}

/**
 * Staff alert for a Contact Us message. Sent with the customer's address as
 * reply-to, so hitting Reply answers them directly. Plain like the new-order
 * alert: it's an internal note, not a branded email.
 */
export function renderContactAlertEmail(
  input: ContactAlertInput,
): RenderedEmail {
  const subject = `New message from ${input.fullName}`;
  const text = [
    subject,
    "",
    `Email: ${input.email}`,
    `Phone: ${input.phone ?? "not given"}`,
    "",
    input.message,
    "",
    "Reply to this email to answer them. Mark it replied in admin:",
    input.adminUrl,
  ].join("\n");
  const html = `<pre style="font-family:${BODY_FONT};font-size:14px;color:${NAVY};white-space:pre-wrap;">${escapeHtml(text)}</pre>`;
  return { subject, html, text };
}

export interface WarrantyClaimAlertInput {
  fullName: string;
  productName: string;
  orderNumber: string;
  mediaCount: number;
  /** Admin Warranty claims page. */
  adminUrl: string;
}

/** Staff alert for a new warranty claim. Reply goes to the customer. */
export function renderWarrantyClaimAlertEmail(
  input: WarrantyClaimAlertInput,
): RenderedEmail {
  const subject = `Warranty claim: ${input.productName}, from ${input.fullName}`;
  const text = [
    subject,
    "",
    `Order ID they gave: ${input.orderNumber}`,
    `Photos or videos: ${input.mediaCount === 0 ? "none" : input.mediaCount}`,
    "",
    "See the claim and their details in admin:",
    input.adminUrl,
  ].join("\n");
  const html = `<pre style="font-family:${BODY_FONT};font-size:14px;color:${NAVY};white-space:pre-wrap;">${escapeHtml(text)}</pre>`;
  return { subject, html, text };
}

export interface ComplaintAckInput {
  name: string;
  /** What they sent: a Contact Us message or a warranty claim. */
  kind: "message" | "warranty";
  /** For a claim: the product. */
  productName?: string;
  siteUrl?: string;
}

/**
 * Acknowledges a Contact Us message or warranty claim straight away
 * (Consumer Protection (E-Commerce) Rules 2020: acknowledge a complaint
 * within 48 hours, resolve it within one month). Owner, 2026-12-10.
 */
export function renderComplaintAckEmail(
  input: ComplaintAckInput,
): RenderedEmail {
  const siteUrl = input.siteUrl ?? "https://www.onwei.in";
  const first = input.name.trim().split(/\s+/)[0] ?? "";
  const what =
    input.kind === "warranty"
      ? `your warranty claim${input.productName ? ` for ${input.productName}` : ""}`
      : "your message";
  const subject =
    input.kind === "warranty"
      ? "We've got your warranty claim"
      : "We've got your message";
  const lines = [
    `Hi ${first || "there"},`,
    "",
    `Thanks for writing to Onwei. We've received ${what}.`,
    "We'll get back to you within 48 hours, and we resolve every complaint within one month at the latest.",
    "",
    "Need to add something? Just reply to this email.",
    "",
    "Team Onwei",
  ];
  const text = lines.join("\n");
  const body = lines
    .map((line) =>
      line
        ? `<p style="margin:0 0 12px;font-family:${BODY_FONT};font-size:14px;line-height:1.6;color:${NAVY};">${escapeHtml(line)}</p>`
        : "",
    )
    .join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f4efe3;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#eaec88;border-radius:28px;">
<tr><td style="padding:28px 28px 8px;"><img src="${siteUrl}/images/email/onwei-logo.png" width="110" alt="Onwei" style="display:block;border:0;height:auto;"></td></tr>
<tr><td style="padding:16px 28px 20px;">${body}</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text };
}
