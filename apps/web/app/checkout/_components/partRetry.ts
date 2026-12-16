import type { OrderDetail } from "@onwei/core";
import { rupees } from "../../../lib/messages/commerce";

/**
 * An unpaid part payment order (owner, 2026-12-16): the shopper can pay the
 * advance again, or pay everything online instead. "In full" starts again
 * from the bag (its items are still there) with online payment picked; the
 * unpaid order is cancelled when the new one is placed. Plain module, so
 * server pages can call it (a "use client" module's functions can't be).
 */
export function partPaymentChoices(order: OrderDetail): {
  advanceLabel: string;
  inFull: { label: string; href: string };
} | null {
  if (order.paymentMethod !== "COD" || order.codAdvance <= 0) return null;
  return {
    advanceLabel: `Pay ${rupees(order.codAdvance)} now, rest on delivery`,
    inFull: {
      // Online has no cash fee.
      label: `Pay ${rupees(order.total - order.codFee)} in full online`,
      href: "/checkout?pay=online",
    },
  };
}
