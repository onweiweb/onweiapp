/**
 * The parts of admin Email that the browser also needs (lists, labels,
 * limits, the AI prompt). No database or secrets here, so client components
 * import it from "@onwei/core/email-shared".
 */

/** Most people one send can go to. Resend Pro allows 50,000 a month. */
export const EMAIL_MAX_RECIPIENTS = 10_000;
/** People per batch request from the admin page (one Resend call each). */
export const EMAIL_SEND_BATCH = 50;
/** Largest HTML file staff can upload. */
export const EMAIL_HTML_MAX_BYTES = 500_000;
/** Gmail cuts emails over about 102KB ("View entire message"). */
export const EMAIL_CLIP_BYTES = 100_000;

export const EMAIL_KINDS = ["MARKETING", "SERVICE"] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];

export const EMAIL_KIND_LABELS: Record<
  EmailKind,
  { label: string; help: string }
> = {
  MARKETING: {
    label: "Offers and news",
    help: "Launches, offers, stories. Goes only to Insiders and newsletter subscribers who haven't unsubscribed. Gets an unsubscribe link.",
  },
  SERVICE: {
    label: "About their order or membership",
    help: "Delivery delays, pre-order dates, Insider card news. Goes to Insiders and anyone who bought. No selling in these.",
  },
};

/**
 * The blanks staff can put in an uploaded email. Each is filled per person
 * when it is sent.
 */
export const EMAIL_MERGE_FIELDS = [
  {
    field: "first_name",
    label: "First name",
    help: 'Their first name, or "there" when we don\'t have one.',
    sample: "Priya",
  },
  {
    field: "full_name",
    label: "Full name",
    help: 'Their full name, or "there" when we don\'t have one.',
    sample: "Priya Sharma",
  },
  {
    field: "insider_code",
    label: "Insider code",
    help: "Their WEI code. People without one are left out of the send.",
    sample: "WEI4821",
  },
  {
    field: "unsubscribe_url",
    label: "Unsubscribe link",
    help: 'Put it in a link: <a href="{{unsubscribe_url}}">Unsubscribe</a>. Without it, offers emails get a small unsubscribe line added at the bottom.',
    sample: "https://www.onwei.in/email/unsubscribe",
  },
] as const;

export type EmailMergeFieldName = (typeof EMAIL_MERGE_FIELDS)[number]["field"];

export const EMAIL_SAMPLE_VALUES = Object.fromEntries(
  EMAIL_MERGE_FIELDS.map((f) => [f.field, f.sample]),
) as Record<EmailMergeFieldName, string>;

/**
 * A prompt staff paste into an AI chat (ChatGPT, Claude, Gemini) together
 * with their HTML, so it comes back ready to upload.
 */
export const EMAIL_AI_PROMPT = `I'm sending this HTML email to many people from our store's email tool. Please change the HTML I paste below so it is ready to upload. Keep my design, colours, words and images exactly as they are, and only change what is listed here.

1. Personal blanks. Our tool fills these in for each person when it sends. Write them exactly like this, with two curly brackets and no spaces:
   - {{first_name}} for the person's first name (for example "Hi {{first_name}},")
   - {{full_name}} for their full name
   - {{insider_code}} for their Onwei Insider code (for example WEI4821)
   - {{unsubscribe_url}} for the unsubscribe link, used as a link address: <a href="{{unsubscribe_url}}">Unsubscribe</a>
   Replace any placeholder name, sample code or other blank already in my email (like [Name], *|FNAME|*, {{name}} or "Priya") with the right one above. Do not invent any other {{...}} blanks; the tool can only fill these four.

2. Unsubscribe. If the email has a footer, add a small "Unsubscribe" link in it using {{unsubscribe_url}}. If there is no footer, add one line at the bottom: "Don't want these emails? Unsubscribe", with Unsubscribe linking to {{unsubscribe_url}}.

3. Make it work in every inbox (Gmail, Outlook, Apple Mail, phones):
   - Layout with tables (role="presentation"), 600px wide, centred. No flexbox, grid or position.
   - Put styles inline on each element. A <style> block is fine only for phone sizes (@media).
   - No JavaScript, forms, buttons with actions, iframes, videos, SVG or external CSS files. Use a photo that links to a video instead of a video.
   - Fonts: keep my brand font if there is one, but always add a fallback like Arial, Helvetica, sans-serif.
   - Buttons should be links (<a>) styled to look like buttons.
   - Every image needs width set and an alt text describing it. The main message must also be in real text, not only inside an image.
   - Every link must start with https://.

4. Images. Keep image file names as they are (for example src="hero.jpg"). I will upload the images separately and the tool will connect them by file name. Do not turn images into data: code.

5. Keep the whole file under 100KB. Remove comments, unused styles and repeated code.

Reply with only the finished HTML, from <!DOCTYPE html> to </html>, nothing else.

Here is my HTML:
`;

/** Who a send can go to: everyone with an email, one row per address. */
export const EMAIL_GROUPS = [
  "all",
  "insiders",
  "customers",
  "bought",
  "notBought",
  "preorder",
  "subscribers",
] as const;
export type EmailGroup = (typeof EMAIL_GROUPS)[number];

export const EMAIL_GROUP_LABELS: Record<EmailGroup, string> = {
  all: "Everyone",
  insiders: "Insiders",
  customers: "Customers (not Insiders)",
  bought: "Bought something",
  notBought: "Signed in, not bought yet",
  preorder: "Has a pre-order",
  subscribers: "Newsletter subscribers",
};

export interface EmailContactFilter {
  group: EmailGroup;
  /** yyyy-mm-dd, India time: joined on or after / on or before. */
  from?: string;
  to?: string;
  /** Name, email or Insider code. */
  q?: string;
}

/**
 * Who staff chose: everyone matching a filter (minus a few they unticked),
 * or only the people they ticked. Keys are lowercased email addresses.
 */
export type EmailSelection =
  | { mode: "filter"; filter: EmailContactFilter; except?: string[] }
  | { mode: "picked"; keys: string[] };

/** One row of the people list in admin. */
export interface EmailContactRow {
  key: string;
  name: string;
  email: string;
  insider: boolean;
  customer: boolean;
  subscriber: boolean;
  insiderCode: string | null;
  orders: number;
  /** Can get offers and news (agreed and not unsubscribed). */
  offersOk: boolean;
  joinedAt: string;
}

/** Counts for "who will get it", no names or addresses. */
export interface EmailPlanCounts {
  matched: number;
  /** Unsubscribed (marketing only). */
  unsubscribed: number;
  /** Haven't agreed to this kind of email. */
  noPermission: number;
  /** The email needs something they don't have (an Insider code). */
  missingValue: number;
  willGet: number;
  overLimit: boolean;
}

/** Plain description of a selection, for the send log. */
export function emailSelectionLabel(selection: EmailSelection): string {
  if (selection.mode === "picked") {
    const n = new Set(selection.keys).size;
    return `${n} picked ${n === 1 ? "person" : "people"}`;
  }
  const { filter } = selection;
  const parts = [EMAIL_GROUP_LABELS[filter.group]];
  if (filter.from || filter.to) {
    parts.push(
      `joined ${[filter.from ? `from ${filter.from}` : "", filter.to ? `to ${filter.to}` : ""].filter(Boolean).join(" ")}`,
    );
  }
  if (filter.q?.trim())
    parts.push(`matching "${filter.q.trim().slice(0, 40)}"`);
  const except = new Set(selection.except ?? []).size;
  if (except) parts.push(`minus ${except} unticked`);
  return parts.join(", ");
}

/** What the upload check found. */
export interface EmailHtmlCheck {
  /** Must be fixed before sending. */
  problems: string[];
  /** Worth fixing, sending still allowed. */
  warnings: string[];
  /** What we changed or will add. */
  notes: string[];
  /** Size of the HTML, in KB. */
  sizeKb: number;
}
