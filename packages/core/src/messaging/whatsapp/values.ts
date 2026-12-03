/**
 * Every value a WhatsApp template blank can be filled with, in one list.
 * Each kind of message (purposes.ts) says which of these it can fill; admin
 * shows the whole list and greys out the rest. No database or secrets here,
 * so client components can import it.
 */

export const WHATSAPP_VALUE_GROUPS = [
  "The person",
  "Links",
  "Dates",
  "The order",
  "Credit",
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
    key: "orderPath",
    label: "Order page (end of the button link)",
    sample: "ONW1042",
    group: "Links",
    onlyFor: "pre-order messages",
  },
  {
    key: "insidersLink",
    label: "Insiders page link",
    sample: "https://www.onwei.in/insiders",
    group: "Links",
    onlyFor: "",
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
    key: "orderNumber",
    label: "Order number",
    sample: "ONW1042",
    group: "The order",
    onlyFor: "pre-order messages",
  },
  {
    key: "product",
    label: "What they ordered",
    sample: "Onwei Paddle Pro x 1",
    group: "The order",
    onlyFor: "pre-order reserved and balance messages",
  },
  {
    key: "paidNow",
    label: "Amount paid now",
    sample: "₹900",
    group: "The order",
    onlyFor: "pre-order reserved and balance messages",
  },
  {
    key: "balance",
    label: "Balance to pay",
    sample: "₹2,500",
    group: "The order",
    onlyFor: "pre-order reserved and balance messages",
  },
  {
    key: "balanceDueBy",
    label: "Balance due by (date)",
    sample: "20 Dec 2026",
    group: "The order",
    onlyFor: "pre-order reserved and balance messages",
  },
  {
    key: "shipDate",
    label: "Expected to ship (date)",
    sample: "5 Jan 2027",
    group: "The order",
    onlyFor: "pre-order reserved and balance messages",
  },
  {
    key: "amount",
    label: "Credit amount",
    sample: "₹900",
    group: "Credit",
    onlyFor: "the pre-order credit message",
  },
  {
    key: "creditCode",
    label: "Credit code",
    sample: "CR-7K2M9Q",
    group: "Credit",
    onlyFor: "the pre-order credit message",
  },
  {
    key: "validUntil",
    label: "Credit valid until",
    sample: "20 Nov 2027",
    group: "Credit",
    onlyFor: "the pre-order credit message",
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
