import type { OrderStatus } from "@onwei/database";

/**
 * Legal forward transitions for Order.status (packages/database/prisma/schema.prisma).
 * Terminal states (REFUNDED) have no outgoing transitions.
 */
const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  // Retired with the pre-order deposit (pre-orders are paid in full now).
  // The value stays in the database enum until the clean-up migration.
  RESERVED: ["CANCELLED"],
  // The courier can pick up an order nobody marked packed, and a delivery
  // can be seen without the out-for-delivery scan (iThink updates are read
  // when staff press "Update", so steps get skipped).
  CONFIRMED: ["PACKED", "SHIPPED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["OUT_FOR_DELIVERY", "DELIVERED"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: ["RETURN_REQUESTED"],
  CANCELLED: ["REFUNDED"],
  // Back to DELIVERED when every return on the order was rejected.
  RETURN_REQUESTED: ["RETURNED", "DELIVERED"],
  RETURNED: ["REFUNDED"],
  REFUNDED: [],
};

/** Whether an order may move from `from` to `to`. Same-state is never a transition. */
export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/** All statuses an order in `from` may legally move to next. */
export function nextStatuses(from: OrderStatus): readonly OrderStatus[] {
  return ALLOWED_TRANSITIONS[from];
}
