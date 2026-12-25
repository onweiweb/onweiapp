/**
 * Every value a WhatsApp template blank can be filled with, in one list.
 * Each kind of message (purposes.ts) says which of these it can fill; admin
 * shows the whole list and greys out the rest. No database or secrets here,
 * so client components can import it.
 */

export const WHATSAPP_VALUE_GROUPS = [
  "The person",
  "The order",
  "Links",
  "Dates",
  "Sign-in",
] as const;
export type WhatsAppValueGroup = (typeof WHATSAPP_VALUE_GROUPS)[number];

export interface WhatsAppValue {
  key: string;
  /** Shown in admin. */
  label: string;
  /** Example for the admin preview and the test send. */
  sample: string;
  group: WhatsAppValueGroup;
  /** Shown in admin when a message can't use it. */
  onlyFor: string;
}

export const WHATSAPP_VALUES = [
  {
    key: "firstName",
    label: "First name",
    sample: "Priya",
    group: "The person",
    onlyFor: "",
  },
  {
    key: "fullName",
    label: "Full name",
    sample: "Priya Sharma",
    group: "The person",
    onlyFor: "",
  },
  {
    key: "email",
    label: "Email address",
    sample: "priya@example.com",
    group: "The person",
    onlyFor: "Insider messages",
  },
  {
    key: "insiderCode",
    label: "Insider code",
    sample: "WEI4821",
    group: "The person",
    onlyFor: "Insider messages",
  },
  {
    key: "addressLink",
    label: "Address form link (full link)",
    sample: "https://www.onwei.in/insider/address?t=…",
    group: "Links",
    onlyFor: "Insider messages",
  },
  {
    key: "addressToken",
    label: "Address form link (end of the button link)",
    sample: "cm3x9k2.1798000000.Ab3dEf",
    group: "Links",
    onlyFor: "Insider messages",
  },
  {
    key: "orderNumber",
    label: "Order number (also the end of a View order button link)",
    sample: "ONW1002",
    group: "The order",
    onlyFor: "order messages",
  },
  {
    key: "orderTotal",
    label: "Order total",
    sample: "₹1,880",
    group: "The order",
    onlyFor: "order messages",
  },
  {
    key: "cashDue",
    label: "Cash to pay on delivery (₹0 when paid online)",
    sample: "₹1,101",
    group: "The order",
    onlyFor: "order messages",
  },
  {
    key: "orderItems",
    label: "What they ordered",
    sample: "OnWei Flow Pose-itive x 1",
    group: "The order",
    onlyFor: "order messages",
  },
  {
    key: "orderLink",
    label: "Order page link (full link)",
    sample: "https://www.onwei.in/account/orders/ONW1002",
    group: "The order",
    onlyFor: "order messages",
  },
  {
    key: "shipDate",
    label: "Pre-order ships from (date)",
    sample: "7 January 2027",
    group: "The order",
    onlyFor: "pre-order confirmed",
  },
  {
    key: "courierName",
    label: "Courier",
    sample: "Delhivery",
    group: "The order",
    onlyFor: "shipping messages",
  },
  {
    key: "trackingNumber",
    label: "Tracking number",
    sample: "1234567890",
    group: "The order",
    onlyFor: "shipping messages",
  },
  {
    key: "trackingLink",
    label: "Tracking link (full link)",
    sample: "https://www.ithinklogistics.co.in/postship/tracking/1234567890",
    group: "The order",
    onlyFor: "shipping messages",
  },
  {
    key: "refundAmount",
    label: "Refund amount",
    sample: "₹1,880",
    group: "The order",
    onlyFor: "the refund message",
  },
  {
    key: "insidersLink",
    label: "Insiders page link",
    sample: "https://www.onwei.in/insiders",
    group: "Links",
    onlyFor: "",
  },
  {
    key: "checkoutLink",
    label: "Checkout link (their bag, ready to pay)",
    sample: "https://www.onwei.in/checkout",
    group: "Links",
    onlyFor: "the Finish your order message",
  },
  {
    key: "siteLink",
    label: "Website link",
    sample: "https://www.onwei.in",
    group: "Links",
    onlyFor: "",
  },
  {
    key: "preorderDate",
    label: "Insider pre-orders open (date)",
    sample: "10 Dec",
    group: "Dates",
    onlyFor: "",
  },
  {
    key: "publicLaunchDate",
    label: "Everyone else gets in (date)",
    sample: "16 Dec",
    group: "Dates",
    onlyFor: "",
  },
  {
    key: "code",
    label: "The 6-digit sign-in code",
    sample: "482913",
    group: "Sign-in",
    onlyFor: "the sign-in code message",
  },
] as const satisfies readonly WhatsAppValue[];

export type WhatsAppValueKey = (typeof WHATSAPP_VALUES)[number]["key"];

const BY_KEY = new Map<string, WhatsAppValue>(
  WHATSAPP_VALUES.map((value) => [value.key, value]),
);

export function whatsAppValue(key: string): WhatsAppValue | undefined {
  return BY_KEY.get(key);
}

/** A blank set to "Same text for everyone" is stored as "text:<the text>". */
export const FIXED_TEXT_PREFIX = "text:";
const MAX_FIXED_TEXT = 300;

export function isFixedText(entry: string): boolean {
  return entry.startsWith(FIXED_TEXT_PREFIX);
}

/** WhatsApp refuses values with new lines, tabs or long runs of spaces. */
export function cleanFixedText(text: string): string {
  return text
    .replace(/[\r\n\t]+/g, " ")
    .replace(/ {2,}/g, " ")
    .trim()
    .slice(0, MAX_FIXED_TEXT);
}

export function fixedTextEntry(text: string): string {
  return `${FIXED_TEXT_PREFIX}${text}`;
}

export function fixedTextOf(entry: string): string {
  return isFixedText(entry) ? entry.slice(FIXED_TEXT_PREFIX.length) : "";
}

/** How a saved entry reads in admin and the preview. */
export function labelOfEntry(entry: string): string {
  if (isFixedText(entry)) return cleanFixedText(fixedTextOf(entry)) || "…";
  return whatsAppValue(entry)?.label ?? entry;
}

/** "10 Dec", India time, for the date values. */
export function shortIndianDate(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

// ---------- Button links ----------

/**
 * What the end of a button link needs, read from the button's link in
 * Gupshup. Order buttons end in `/account/orders/{{1}}` and need only the
 * order number; address buttons end in `/insider/address?t={{1}}` and need
 * only the address code. Any other link with a fixed start can't take a full
 * link either. On 2026-12-25 the Pre-order confirmed button had the full
 * order link in that blank, so every customer got a "Page not found".
 */
export type ButtonLinkNeed = "orderNumber" | "addressToken" | "end" | "any";

export function buttonLinkNeed(url: string | null | undefined): ButtonLinkNeed {
  const start = (url ?? "").split("{{")[0] ?? "";
  if (!start) return "any";
  if (/\/account\/orders\/$/.test(start)) return "orderNumber";
  if (/\/insider\/address\?t=$/.test(start)) return "addressToken";
  return "end";
}

/** Values that are a whole web address (they start with https://). */
const FULL_LINK_KEYS = new Set([
  "addressLink",
  "orderLink",
  "trackingLink",
  "insidersLink",
  "checkoutLink",
  "siteLink",
]);

/** True when this value can go at the end of a button link with this need. */
export function buttonValueFits(key: string, need: ButtonLinkNeed): boolean {
  if (need === "orderNumber") return key === "orderNumber";
  if (need === "addressToken") return key === "addressToken";
  if (need === "end") return !FULL_LINK_KEYS.has(key);
  return true;
}

/** A plain reason for staff when the value doesn't fit, else null. */
export function buttonValueProblem(
  key: string,
  url: string | null | undefined,
): string | null {
  const need = buttonLinkNeed(url);
  if (buttonValueFits(key, need)) return null;
  if (need === "orderNumber")
    return "This button's link already ends in /account/orders/, so the end of the link must be the order number. Anything else opens “Page not found”.";
  if (need === "addressToken")
    return "This button opens the address form, so the end of the link must be “Address form link (end of the button link)”.";
  return "This button's link already starts with the web address, so the end of the link can't be a full link.";
}

/**
 * Checks the button blanks of a set of values (body blanks first, then one
 * per button blank, in Gupshup order). Returns the first problem or null.
 */
export function buttonValuesProblem(
  keys: readonly string[],
  template: { bodyValues: number; buttonLinks?: readonly string[] },
): string | null {
  const links = template.buttonLinks ?? [];
  for (let i = 0; i < links.length; i++) {
    const key = keys[template.bodyValues + i];
    if (key === undefined) continue;
    const problem = buttonValueProblem(key, links[i]);
    if (problem) return problem;
  }
  return null;
}
