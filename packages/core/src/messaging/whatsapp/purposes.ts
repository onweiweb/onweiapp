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

// Every order message can fill these.
const ORDER: WhatsAppValueKey[] = [
  "firstName",
  "fullName",
  "orderNumber",
  "orderTotal",
  "cashDue",
  "orderItems",
  "orderLink",
];
const SHIPPING: WhatsAppValueKey[] = [
  "courierName",
  "trackingNumber",
  "trackingLink",
];

/**
 * The deposit pre-order messages, removed with the deposit flow (pre-orders
 * are paid in full now). The values stay in the database enum until the
 * clean-up migration, so old log rows still need a name.
 */
export const RETIRED_PURPOSES = [
  "PREORDER_RESERVED",
  "PREORDER_BALANCE",
  "PREORDER_CREDIT",
] as const;
type RetiredPurpose = (typeof RETIRED_PURPOSES)[number];

/** Messages with one fixed template each. Campaigns pick any template. */
export type TemplatePurpose = Exclude<
  WhatsAppPurpose,
  "CAMPAIGN" | RetiredPurpose
>;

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

// Order updates (owner, 2026-12-10). Sent with the matching email, to the
// phone on the order. Utility templates; each is off until staff switch it on.
const orderMessage = (
  purpose: TemplatePurpose,
  title: string,
  whenSent: string,
  usual: WhatsAppValueKey[],
  extra: WhatsAppValueKey[] = [],
): WhatsAppPurposeInfo => ({
  purpose,
  title,
  whenSent,
  category: "Utility",
  variables: values(...usual),
  available: [...new Set([...ORDER, ...extra, ...SITE_WIDE])],
  allowsFixedText: true,
  respectsOptOut: true,
  allowsImage: true,
});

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

  ORDER_CONFIRMED: orderMessage(
    "ORDER_CONFIRMED",
    "Order confirmed",
    "When an order is paid online, or placed with cash on delivery.",
    ["firstName", "orderNumber", "orderTotal", "orderNumber"],
  ),
  PREORDER_CONFIRMED: orderMessage(
    "PREORDER_CONFIRMED",
    "Pre-order confirmed",
    "When a pre-order is paid. Sent instead of Order confirmed.",
    ["firstName", "orderNumber", "shipDate", "orderNumber"],
    ["shipDate"],
  ),
  ORDER_SHIPPED: orderMessage(
    "ORDER_SHIPPED",
    "Order shipped",
    "When the courier picks the order up (from iThink, or when staff mark it shipped).",
    ["firstName", "orderNumber", "courierName", "orderNumber"],
    SHIPPING,
  ),
  ORDER_OUT_FOR_DELIVERY: orderMessage(
    "ORDER_OUT_FOR_DELIVERY",
    "Out for delivery",
    "When the courier says the order is out for delivery today.",
    ["firstName", "orderNumber", "orderNumber"],
    SHIPPING,
  ),
  ORDER_DELIVERED: orderMessage(
    "ORDER_DELIVERED",
    "Order delivered",
    "When the courier marks the order delivered, or staff do.",
    ["firstName", "orderNumber", "orderNumber"],
    SHIPPING,
  ),
  ORDER_CANCELLED: orderMessage(
    "ORDER_CANCELLED",
    "Order cancelled",
    "When staff cancel a paid or cash on delivery order. Not for unpaid checkouts that lapse.",
    ["firstName", "orderNumber"],
  ),
  ORDER_REFUNDED: orderMessage(
    "ORDER_REFUNDED",
    "Refund sent",
    "When a refund is sent, from a cancelled order or a return.",
    ["firstName", "refundAmount", "orderNumber"],
    ["refundAmount"],
  ),
  // Owner, 2026-12-16: staff remind a shopper whose online checkout wasn't
  // paid. Meta treats cart reminders as Marketing, so it only goes to people
  // who agreed to WhatsApp offers (Insiders, or the checkout tick box).
  CHECKOUT_REMINDER: {
    purpose: "CHECKOUT_REMINDER",
    title: "Finish your order",
    whenSent:
      "When staff press Remind on WhatsApp on an unpaid checkout (Orders, Unpaid checkouts). Only to Insiders and shoppers who agreed to WhatsApp offers.",
    category: "Marketing",
    variables: values("firstName", "orderItems", "checkoutLink"),
    available: [
      ...new Set([...ORDER, "checkoutLink", ...SITE_WIDE]),
    ] as WhatsAppValueKey[],
    allowsFixedText: true,
    respectsOptOut: true,
    allowsImage: true,
  },
};

export const WHATSAPP_PURPOSE_LIST = Object.values(WHATSAPP_PURPOSES);

/** The admin name of a message kind, including retired ones in old logs. */
export function whatsAppPurposeTitle(purpose: WhatsAppPurpose): string {
  if (purpose === "CAMPAIGN") return "Sent from Insiders";
  if ((RETIRED_PURPOSES as readonly string[]).includes(purpose))
    return "Old pre-order message";
  return WHATSAPP_PURPOSES[purpose as TemplatePurpose].title;
}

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
