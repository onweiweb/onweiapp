import type { Prisma } from "@onwei/database";

// An online checkout the shopper never paid for (they closed Razorpay, the
// hold ran out, or they checked out again). The system cancels these by
// itself, so they aren't real cancellations; admin shows them as "Not paid"
// and hides them from the order list by default (owner, 2026-12-11).

export function isUnpaidCheckout(order: {
  status: string;
  paymentMethod: string;
  paidAt: Date | null;
}): boolean {
  return (
    order.status === "CANCELLED" &&
    order.paymentMethod === "RAZORPAY" &&
    order.paidAt === null
  );
}

/** The same rule as a database filter. */
export const UNPAID_CHECKOUT_WHERE = {
  status: "CANCELLED",
  paymentMethod: "RAZORPAY",
  paidAt: null,
} satisfies Prisma.OrderWhereInput;
