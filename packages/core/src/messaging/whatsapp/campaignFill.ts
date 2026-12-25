import type { GupshupTemplateSummary } from "./gupshupTemplates";
import {
  buttonLinkNeed,
  buttonValuesProblem,
  cleanFixedText,
  whatsAppValue,
} from "./values";

/**
 * The parts of an Insiders WhatsApp send that the admin page also needs in
 * the browser (blank kinds, preview text, checks). No database or secrets
 * here, so client components can import it from "@onwei/core/campaign-fill".
 */

export const CAMPAIGN_FILL_KINDS = [
  "firstName",
  "fullName",
  "insiderCode",
  "addressLink",
  "addressToken",
  "orderNumber",
  "orderStatus",
  "orderItems",
  "orderTotal",
  "orderLink",
  "text",
] as const;
export type CampaignFillKind = (typeof CAMPAIGN_FILL_KINDS)[number];

export interface CampaignFillSlot {
  kind: CampaignFillKind;
  /** Only for "text". */
  text?: string;
}

type MemberKind = Exclude<CampaignFillKind, "text">;
const PERSON_KINDS = [
  "firstName",
  "fullName",
  "insiderCode",
  "addressLink",
  "addressToken",
] as const satisfies readonly MemberKind[];

/**
 * Filled from each person's latest paid order (owner, 2026-12-11: order
 * updates by hand too, beside the automatic ones). People without an order
 * are left out of a send that uses them.
 */
export const ORDER_FILL_KINDS = [
  "orderNumber",
  "orderStatus",
  "orderItems",
  "orderTotal",
  "orderLink",
] as const satisfies readonly MemberKind[];

// Person labels and samples come from the one list of WhatsApp values
// (values.ts); the order ones say "latest order" so staff know which.
export const CAMPAIGN_FILL_LABELS = {
  ...Object.fromEntries(
    PERSON_KINDS.map((kind) => [kind, whatsAppValue(kind)!.label]),
  ),
  orderNumber:
    "Latest order: number (also the end of a View or Track order link)",
  orderStatus: "Latest order: status in words (e.g. confirmed, shipped)",
  orderItems: "Latest order: what they ordered",
  orderTotal: "Latest order: total",
  orderLink: "Latest order: order page link (full link)",
  text: "Same text for everyone",
} as Record<CampaignFillKind, string>;

/** Sample values for the preview and the test send. */
export const CAMPAIGN_SAMPLE = {
  ...Object.fromEntries(
    PERSON_KINDS.map((kind) => [kind, whatsAppValue(kind)!.sample]),
  ),
  orderNumber: whatsAppValue("orderNumber")!.sample,
  orderStatus: "confirmed",
  orderItems: whatsAppValue("orderItems")!.sample,
  orderTotal: whatsAppValue("orderTotal")!.sample,
  orderLink: whatsAppValue("orderLink")!.sample,
} as Record<MemberKind, string>;

/** Most people a single send can go to. Meta's daily limits are lower. */
export const CAMPAIGN_MAX_RECIPIENTS = 5000;
export const CAMPAIGN_BATCH_SIZE = 20;

/** How many blanks a template has, body first then the button link. */
export function campaignSlotCount(
  template: Pick<GupshupTemplateSummary, "bodyValues" | "buttonValues">,
): number {
  return template.bodyValues + template.buttonValues;
}

/** A sensible first guess: name, then code, then the address link. */
export function suggestCampaignFill(
  template: Pick<GupshupTemplateSummary, "bodyValues" | "buttonValues"> & {
    buttonLinks?: readonly string[];
  },
): CampaignFillSlot[] {
  const body: CampaignFillKind[] = ["firstName", "insiderCode", "addressLink"];
  const slots: CampaignFillSlot[] = [];
  for (let i = 0; i < template.bodyValues; i++) {
    const kind = body[i];
    slots.push(kind ? { kind } : { kind: "text", text: "" });
  }
  for (let i = 0; i < template.buttonValues; i++) {
    // An order button's link ends in the order number; anything else
    // (the address form) in the address code.
    const need = buttonLinkNeed(template.buttonLinks?.[i]);
    slots.push({
      kind: need === "orderNumber" ? "orderNumber" : "addressToken",
    });
  }
  return slots;
}

/** WhatsApp refuses values with new lines, tabs or long runs of spaces. */
export const cleanFillText = cleanFixedText;

/** Returns a plain error for staff, or null when the fill can be sent. */
export function checkCampaignFill(
  template: Pick<
    GupshupTemplateSummary,
    "status" | "category" | "header" | "bodyValues" | "buttonValues"
  > & { buttonLinks?: readonly string[] },
  fill: CampaignFillSlot[],
  headerImageUrl: string | null,
): string | null {
  if (template.status !== "APPROVED") {
    return "This template isn't approved yet, so WhatsApp won't send it.";
  }
  if (!["UTILITY", "MARKETING"].includes(template.category)) {
    return "Only utility and marketing templates can be sent from here.";
  }
  if (template.header === "UNSUPPORTED") {
    return "This template has a video or document header, which can't be sent from here yet.";
  }
  if (template.header === "IMAGE" && !headerImageUrl) {
    return "This template has an image at the top. Add the image first.";
  }
  if (fill.length !== campaignSlotCount(template)) {
    return "Fill in every blank in the message.";
  }
  for (const slot of fill) {
    if (slot.kind === "text" && !cleanFillText(slot.text ?? "")) {
      return "Type the text for every blank set to “Same text for everyone”.";
    }
  }
  return buttonValuesProblem(
    fill.map((slot) => slot.kind),
    template,
  );
}

/**
 * Who a send can go to (owner, 2026-12-11): everyone with a phone number,
 * Insiders and customers together, one row per number.
 */
export const CONTACT_GROUPS = [
  "all",
  "insiders",
  "customers",
  "bought",
  "notBought",
  "preorder",
  "noAddress",
  "addressShared",
] as const;
export type ContactGroup = (typeof CONTACT_GROUPS)[number];

export const CONTACT_GROUP_LABELS: Record<ContactGroup, string> = {
  all: "Everyone",
  insiders: "Insiders",
  customers: "Customers (not Insiders)",
  bought: "Bought something",
  notBought: "Signed in, not bought yet",
  preorder: "Has a pre-order",
  noAddress: "Insiders without a card address",
  addressShared: "Insiders who shared their address",
};

export interface ContactFilter {
  group: ContactGroup;
  /** yyyy-mm-dd, India time: joined on or after / on or before. */
  from?: string;
  to?: string;
  /** Name or phone number. */
  q?: string;
}

/**
 * Who staff chose: everyone matching a filter (minus a few they unticked),
 * or only the people they ticked. Keys are phone numbers (E.164).
 */
export type ContactSelection =
  | { mode: "filter"; filter: ContactFilter; except?: string[] }
  | { mode: "picked"; keys: string[] };

/** One row of the people list in admin. */
export interface ContactRow {
  key: string;
  name: string;
  phone: string;
  insider: boolean;
  customer: boolean;
  insiderCode: string | null;
  addressShared: boolean;
  orders: number;
  /** Their latest paid order's number, if any. */
  latestOrder: string | null;
  /** Agreed to marketing messages (Insiders count as agreed). */
  marketingOk: boolean;
  joinedAt: string;
}

/** Plain description of a selection, for the send log. */
export function selectionLabel(selection: ContactSelection): string {
  if (selection.mode === "picked") {
    const n = new Set(selection.keys).size;
    return `${n} picked ${n === 1 ? "person" : "people"}`;
  }
  const { filter } = selection;
  const parts = [CONTACT_GROUP_LABELS[filter.group]];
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

/** Sample params for the preview and the test send. */
export function sampleCampaignParams(fill: CampaignFillSlot[]): string[] {
  return fill.map((slot) =>
    slot.kind === "text"
      ? cleanFillText(slot.text ?? "") || "…"
      : CAMPAIGN_SAMPLE[slot.kind],
  );
}

/** Puts values into {{1}}, {{2}}... for the preview. */
export function fillTemplateText(text: string, values: string[]): string {
  return text.replace(/\{\{\s*(\d+)\s*\}\}/g, (match, n: string) => {
    const value = values[Number(n) - 1];
    return value === undefined ? match : value;
  });
}
