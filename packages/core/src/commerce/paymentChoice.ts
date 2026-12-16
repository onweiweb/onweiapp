/**
 * How a shopper pays: fully online, cash on delivery, or part payment (a
 * flat advance online now, the rest in cash at the door; owner, 2026-12-16).
 * Plain module (no database), safe for the browser.
 *
 * Part payment is stored as a COD order with `codAdvance` above 0, so every
 * cash on delivery path (iThink collection, payouts, returns to UPI) applies;
 * only the amount at the door changes.
 */

export type PaymentChoice = "RAZORPAY" | "COD" | "PART_COD";

export const PAYMENT_CHOICES: readonly PaymentChoice[] = [
  "RAZORPAY",
  "COD",
  "PART_COD",
];

/** The cash rules, paise. A subset of the shop settings. */
export interface CashRules {
  codEnabled: boolean;
  codPreorderEnabled: boolean;
  codFee: number;
  codMinOrder: number | null;
  codMaxOrder: number | null;
  partCodEnabled: boolean;
  partCodPreorderEnabled: boolean;
  partCodAdvance: number;
  partCodFee: number;
}

export type CashProblem =
  | "OFF"
  | "BELOW_MIN"
  | "ABOVE_MAX"
  /** The advance would cover the whole order: pay online instead. */
  | "ADVANCE_COVERS_TOTAL";

/** The pricing engine only knows online or cash. */
export function engineMethodOf(
  choice: PaymentChoice | null,
): "RAZORPAY" | "COD" | null {
  if (choice === null) return null;
  return choice === "RAZORPAY" ? "RAZORPAY" : "COD";
}

/** The cash fee for this choice, paise (0 when paying online). */
export function cashFeeFor(
  rules: Pick<CashRules, "codFee" | "partCodFee">,
  choice: PaymentChoice | null,
): number {
  if (choice === "COD") return rules.codFee;
  if (choice === "PART_COD") return rules.partCodFee;
  return 0;
}

/** Whether this cash option is switched on for this kind of order. */
export function cashChoiceOn(
  rules: CashRules,
  choice: "COD" | "PART_COD",
  preorder: boolean,
): boolean {
  if (choice === "COD")
    return preorder ? rules.codPreorderEnabled : rules.codEnabled;
  return preorder ? rules.partCodPreorderEnabled : rules.partCodEnabled;
}

/**
 * Why a cash option can't be used for an order of this total (paise, with
 * the option's own fee), or null when it can.
 */
export function cashChoiceProblem(
  rules: CashRules,
  choice: "COD" | "PART_COD",
  input: { total: number; preorder: boolean },
): CashProblem | null {
  if (!cashChoiceOn(rules, choice, input.preorder)) return "OFF";
  if (rules.codMinOrder !== null && input.total < rules.codMinOrder)
    return "BELOW_MIN";
  if (rules.codMaxOrder !== null && input.total > rules.codMaxOrder)
    return "ABOVE_MAX";
  if (choice === "PART_COD" && rules.partCodAdvance >= input.total)
    return "ADVANCE_COVERS_TOTAL";
  return null;
}

/** What is paid online now and what at the door, paise. */
export function paymentSplit(
  choice: PaymentChoice | null,
  total: number,
  advance: number,
): { payNow: number; payOnDelivery: number } {
  if (choice === "COD") return { payNow: 0, payOnDelivery: total };
  if (choice === "PART_COD") {
    const now = Math.max(0, Math.min(advance, total));
    return { payNow: now, payOnDelivery: total - now };
  }
  return { payNow: total, payOnDelivery: 0 };
}

/** Cash still to collect at the door for a COD order, paise. */
export function cashDueAtDoor(order: {
  paymentMethod: "RAZORPAY" | "COD";
  total: number;
  codAdvance: number;
}): number {
  if (order.paymentMethod !== "COD") return 0;
  return Math.max(0, order.total - order.codAdvance);
}

/** A part payment order (COD with an advance paid online). */
export function isPartCod(order: {
  paymentMethod: "RAZORPAY" | "COD";
  codAdvance: number;
}): boolean {
  return order.paymentMethod === "COD" && order.codAdvance > 0;
}
