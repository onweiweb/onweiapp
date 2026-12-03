import type { WhatsAppPurpose } from "@onwei/database";
import {
  cleanFixedText,
  fixedTextOf,
  isFixedText,
  whatsAppValue,
  type WhatsAppValueKey,
} from "./values";

/**
 * Every kind of WhatsApp message Onwei sends, and which values each one can
 * put into its template. Staff pick the template's variable order from this
 * list in admin, so a typo can never send a broken message. Adding a new kind
 * of message means a new enum value, a new entry here and a call site.
 */
export interface WhatsAppVariable {
  key: string;
  /** Shown in admin. */
  label: string;
  /** Example value for the admin test send. */
  sample: string;
}

function values(...keys: WhatsAppValueKey[]): WhatsAppVariable[] {
  return keys.map((key) => {
    const value = whatsAppValue(key)!;
    return { key, label: value.label, sample: value.sample };
  });
}

// Filled for every message except the sign-in code (sendWhatsApp adds them).
const SITE_WIDE: WhatsAppValueKey[] = [
  "insidersLink",
  "siteLink",
  "preorderDate",
  "publicLaunchDate",
];
// Most useful first: a new template's blanks are guessed in this order.
const MEMBER: WhatsAppValueKey[] = [
  "firstName",
  "insiderCode",
  "addressLink",
  "addressToken",
  "fullName",
  "email",
];
const ORDER: WhatsAppValueKey[] = [
  "firstName",
  "fullName",
  "orderNumber",
  "orderPath",
  "product",
  "paidNow",
  "balance",
  "balanceDueBy",
  "shipDate",
];

/** Messages with one fixed template each. Campaigns pick any template. */
export type TemplatePurpose = Exclude<WhatsAppPurpose, "CAMPAIGN">;

export interface WhatsAppPurposeInfo {
  purpose: TemplatePurpose;
  /** Admin card title. */
  title: string;
  /** Admin help text: when it is sent. */
  whenSent: string;
  /** The Meta category the template should be approved under. */
  category: "Authentication" | "Utility" | "Marketing";
  /** The usual values, in the usual order (the first guess for a template). */
  variables: WhatsAppVariable[];
  /** Every value this message can fill (see values.ts). */
  available: WhatsAppValueKey[];
  /** Whether a blank can be "Same text for everyone". */
  allowsFixedText: boolean;
  /** Sign-in codes are asked for by the person, so STOP does not block them. */
  respectsOptOut: boolean;
  /** Authentication templates can't have an image. */
  allowsImage: boolean;
}

export const WHATSAPP_PURPOSES: Record<TemplatePurpose, WhatsAppPurposeInfo> = {
  SIGN_IN_CODE: {
    purpose: "SIGN_IN_CODE",
    title: "Sign-in code",
    whenSent:
      "When a shopper picks WhatsApp to get their sign-in code, or adds a phone number in My Account.",
    category: "Authentication",
    variables: values("code"),
    available: ["code"],
    allowsFixedText: false,
    respectsOptOut: false,
    allowsImage: false,
  },
  WAITLIST_JOINED: {
    purpose: "WAITLIST_JOINED",
    title: "Welcome to Insiders",
    whenSent:
      "Right after someone signs up as an Insider (the waitlist form before launch, the Insiders page after).",
    category: "Utility",
    variables: values("firstName"),
    available: [...MEMBER, ...SITE_WIDE],
    allowsFixedText: true,
    respectsOptOut: true,
    allowsImage: true,
  },
  INSIDER_CODE: {
    purpose: "INSIDER_CODE",
    title: "Insider code and address link",
    whenSent:
      "With the Insider email, when staff press send on Insiders > Email. Only members with a phone number.",
    category: "Utility",
    variables: values("firstName", "insiderCode", "addressToken"),
    available: [...MEMBER, ...SITE_WIDE],
    allowsFixedText: true,
    respectsOptOut: true,
    allowsImage: true,
  },
  PREORDER_RESERVED: {
    purpose: "PREORDER_RESERVED",
    title: "Pre-order reserved",
    whenSent: "Right after a customer pays the reserve for a pre-order.",
    category: "Utility",
    variables: values(
      "firstName",
      "orderNumber",
      "product",
      "paidNow",
      "balance",
    ),
    available: [...ORDER, ...SITE_WIDE],
    allowsFixedText: true,
    respectsOptOut: true,
    allowsImage: true,
  },
  PREORDER_BALANCE: {
    purpose: "PREORDER_BALANCE",
    title: "Pre-order ready, pay the balance",
    whenSent:
      'When staff press "Stock is in" on the pre-order page, and as reminders after 3 and 7 days if it\'s still unpaid.',
    category: "Utility",
    variables: values("firstName", "orderNumber", "balance", "orderPath"),
    available: [...ORDER, ...SITE_WIDE],
    allowsFixedText: true,
    respectsOptOut: true,
    allowsImage: true,
  },
  PREORDER_CREDIT: {
    purpose: "PREORDER_CREDIT",
    title: "Pre-order credit",
    whenSent:
      "When a pre-order is cancelled (by the customer, by staff, or because the balance wasn't paid in 14 days) and the reserve becomes credit.",
    category: "Utility",
    variables: values("firstName", "amount", "creditCode", "validUntil"),
    available: [
      "firstName",
      "fullName",
      "orderNumber",
      "amount",
      "creditCode",
      "validUntil",
      ...SITE_WIDE,
    ],
    allowsFixedText: true,
    respectsOptOut: true,
    allowsImage: false,
  },
};

export const WHATSAPP_PURPOSE_LIST = Object.values(WHATSAPP_PURPOSES);

/** Whether a saved entry (a value key, or fixed text) fits this message. */
export function isAllowedVariable(
  purpose: TemplatePurpose,
  key: string,
): boolean {
  const info = WHATSAPP_PURPOSES[purpose];
  if (isFixedText(key)) {
    return info.allowsFixedText && cleanFixedText(fixedTextOf(key)) !== "";
  }
  return (info.available as string[]).includes(key);
}

/** Sample values for everything this message can fill, for the test send. */
export function sampleValuesFor(
  purpose: TemplatePurpose,
): Record<string, string> {
  return Object.fromEntries(
    WHATSAPP_PURPOSES[purpose].available.map((key) => [
      key,
      whatsAppValue(key)!.sample,
    ]),
  );
}

/** First word of a full name, for "Hi {{1}}". */
export function firstNameOf(fullName: string | null | undefined): string {
  const first = (fullName ?? "").trim().split(/\s+/)[0];
  return first || "there";
}

/**
 * The template's params in the order staff set. Keys may repeat (some
 * templates need the code twice, once for the body and once for the button).
 * Returns null when a value is missing, so nothing half-filled is sent.
 */
export function buildTemplateParams(
  variables: readonly string[],
  values: Record<string, string | undefined>,
): string[] | null {
  const params: string[] = [];
  for (const key of variables) {
    const value = isFixedText(key)
      ? cleanFixedText(fixedTextOf(key))
      : values[key]?.trim();
    if (!value) return null;
    params.push(value);
  }
  return params;
}
