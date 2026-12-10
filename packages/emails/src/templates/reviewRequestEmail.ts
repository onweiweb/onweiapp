import { DEFAULT_SITE_URL, escapeHtml, firstNameOf } from "./layout";
import type { RenderedEmail } from "./otpEmail";

// "How's your new gear?" (owner, 2026-12-10, like the sample they shared):
// sent 5 days after delivery. Each product bought has a row of 1 to 5 stars;
// a star opens the review page on the site with that rating picked.

const NAVY = "#161845";
const BEIGE = "#eae8d6";
const GREEN = "#eded86";
const CREAM = "#f0e9da";
const HEADING_FONT = "'Helvetica Neue',Helvetica,Arial,sans-serif";
const BODY_FONT = "'IBM Plex Mono','Courier New',Courier,monospace";

export interface ReviewRequestEmailInput {
  name: string | null;
  orderNumber: string;
  items: {
    name: string;
    imageUrl: string | null;
    /** The review page, rating not yet picked (?rating=N is added). */
    reviewUrl: string;
  }[];
  siteUrl?: string;
}

const LABELS = ["Not for me", "Okay", "Good", "Great", "Love it"];

export function renderReviewRequestEmail(
  input: ReviewRequestEmailInput,
): RenderedEmail {
  const siteUrl = input.siteUrl ?? DEFAULT_SITE_URL;
  const first = firstNameOf(input.name);
  const subject =
    input.items.length === 1
      ? `How's your ${input.items[0]!.name}?`
      : "How's your new Onwei gear?";
  const link = (url: string, rating: number) =>
    `${url}${url.includes("?") ? "&" : "?"}rating=${rating}`;
  const starRow = (url: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>${[
      1, 2, 3, 4, 5,
    ]
      .map(
        (n) =>
          `<td align="center" style="padding:4px 2px;"><a href="${escapeHtml(link(url, n))}" style="text-decoration:none;color:${NAVY};font-family:${BODY_FONT};font-size:11px;"><span style="display:block;font-size:22px;line-height:1.1;color:#e0a800;">${"★".repeat(n)}</span>${LABELS[n - 1]}</a></td>`,
      )
      .join("")}</tr></table>`;
  const cards = input.items
    .map(
      (
        item,
      ) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid ${NAVY};border-radius:18px;margin:0 0 14px;"><tr><td style="padding:16px 18px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
${item.imageUrl ? `<td width="72" valign="top" style="padding-right:14px;"><img src="${escapeHtml(item.imageUrl)}" width="64" height="64" alt="" style="display:block;border:0;border-radius:12px;background:${CREAM};object-fit:contain;"></td>` : ""}
<td valign="middle" style="font-family:${HEADING_FONT};font-size:16px;font-weight:700;color:${NAVY};">${escapeHtml(item.name)}</td>
</tr></table>
<p style="margin:12px 0 4px;font-family:${BODY_FONT};font-size:12px;color:${NAVY};">Tap a rating to start your review:</p>
${starRow(item.reviewUrl)}
</td></tr></table>`,
    )
    .join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${BEIGE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BEIGE};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${GREEN};border-radius:28px;">
<tr><td style="padding:32px 28px 8px;"><img src="${siteUrl}/images/email/onwei-logo.png" width="110" alt="Onwei" style="display:block;border:0;height:auto;"></td></tr>
<tr><td style="padding:16px 28px 8px;">
<h1 style="margin:0 0 14px;font-family:${HEADING_FONT};font-size:28px;line-height:1.05;font-weight:800;text-transform:uppercase;color:${NAVY};">${first ? `Hi ${escapeHtml(first)},<br>` : ""}how's it going?</h1>
<p style="margin:0 0 20px;font-family:${BODY_FONT};font-size:14px;line-height:1.6;color:${NAVY};">Your order #${escapeHtml(input.orderNumber)} arrived a few days ago. We'd love to know what you think. It takes a minute, and it helps other movers pick their gear.</p>
${cards}
<p style="margin:16px 0 28px;font-family:${BODY_FONT};font-size:12px;line-height:1.5;color:${NAVY};">Something not right? Just reply to this email and we'll sort it.</p>
</td></tr></table>
</td></tr></table></body></html>`;
  const text = [
    first ? `Hi ${first}, how's it going?` : "How's it going?",
    `Your order #${input.orderNumber} arrived a few days ago. We'd love to know what you think.`,
    "",
    ...input.items.map((item) => `${item.name}: ${item.reviewUrl}`),
    "",
    "Something not right? Just reply to this email and we'll sort it.",
  ].join("\n");
  return { subject, html, text };
}
