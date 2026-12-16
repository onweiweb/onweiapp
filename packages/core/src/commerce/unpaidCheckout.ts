import type { Prisma } from "@onwei/database";

// An online checkout the shopper never paid for (they closed Razorpay, the
// hold ran out, or they checked out again). The system cancels these by
// itself, so they aren't real cancellations; admin shows them as "Not paid"
// and hides them from the order list by default (owner, 2026-12-11).
// A part payment order whose advance was never paid counts too.

export function isUnpaidCheckout(order: {
  status: string;
  paymentMethod: string;
  paidAt: Date | null;
  /** Paise or rupees; above 0 is a part payment order. */
  codAdvance?: { toNumber(): number } | number;
}): boolean {
  const advance =
    typeof order.codAdvance === "number"
      ? order.codAdvance
      : (order.codAdvance?.toNumber() ?? 0);
  return (
    order.status === "CANCELLED" &&
    (order.paymentMethod === "RAZORPAY" || advance > 0) &&
    order.paidAt === null
  );
}

/** The same rule as a database filter. */
export const UNPAID_CHECKOUT_WHERE = {
  status: "CANCELLED",
  OR: [{ paymentMethod: "RAZORPAY" }, { codAdvance: { gt: 0 } }],
  paidAt: null,
} satisfies Prisma.OrderWhereInput;
