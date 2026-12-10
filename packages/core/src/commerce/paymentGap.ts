import { toMinorUnits } from "../catalog/helpers";

/**
 * Paise an open online order is missing: its total minus what was paid and
 * kept (payments less refunds). Shown in admin next to the order status so a
 * "Confirmed" order whose money went back doesn't look paid (owner,
 * 2026-12-10). Zero for cash on delivery, unpaid, cancelled or refunded
 * orders, where the status already says it.
 */
export function unpaidAmount(order: {
  status: string;
  paymentMethod: string;
  total: { toNumber(): number } | number;
  payments: {
    provider: string;
    status: string;
    amount: { toNumber(): number } | number;
    refundedAmount: { toNumber(): number } | number;
  }[];
}): number {
  if (order.paymentMethod !== "RAZORPAY") return 0;
  if (["PENDING", "CANCELLED", "REFUNDED"].includes(order.status)) return 0;
  const kept = order.payments
    .filter(
      (p) =>
        p.provider === "razorpay" &&
        (p.status === "SUCCESS" || p.status === "REFUNDED"),
    )
    .reduce(
      (sum, p) => sum + toMinorUnits(p.amount) - toMinorUnits(p.refundedAmount),
      0,
    );
  const owed = toMinorUnits(order.total) - kept;
  return owed >= 100 ? owed : 0;
}
