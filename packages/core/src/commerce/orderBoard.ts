import type { Prisma } from "@onwei/database";
import { UNPAID_CHECKOUT_WHERE } from "./unpaidCheckout";

// The admin Orders page (owner, 2026-12-11), laid out like Shopify, Amazon
// Seller Central and Shiprocket: one label for the money (Payment) and one
// for the parcel (Delivery) instead of a single status, and tabs that follow
// the work ("To ship" first). Worked out from data we already store.

type Num = { toNumber(): number } | number;
const num = (value: Num) =>
  typeof value === "number" ? value : value.toNumber();

/** "₹4,200", or "₹4,200.50" when there are paise. Takes rupees. */
export function formatInr(value: Num): string {
  const n = num(value);
  const whole = Math.round(n * 100) % 100 === 0;
  return `₹${n.toLocaleString("en-IN", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  })}`;
}

export type LabelTone = "pending" | "active" | "success" | "problem";
export interface BoardLabel {
  text: string;
  tone: LabelTone;
}

export interface BoardOrderInput {
  status: string;
  kind: string;
  paymentMethod: string;
  paidAt: Date | null;
  codCollectedAt: Date | null;
  total: Num;
  courierName: string | null;
  trackingNumber: string | null;
  payments: { status: string; refundedAmount: Num }[];
}

/** Where the money is. */
export function paymentLabel(order: BoardOrderInput): BoardLabel {
  const refunded = order.payments.reduce(
    (sum, p) => sum + num(p.refundedAmount),
    0,
  );
  const total = num(order.total);
  if (order.paymentMethod === "COD") {
    if (order.status === "CANCELLED")
      return { text: "Nothing to collect", tone: "pending" };
    if (order.status === "REFUNDED" || refunded > 0)
      return { text: "Refunded", tone: "active" };
    if (order.codCollectedAt)
      return { text: "Cash collected", tone: "success" };
    return { text: "Cash on delivery, due", tone: "pending" };
  }
  if (!order.paidAt) {
    return order.status === "PENDING"
      ? { text: "Waiting for payment", tone: "pending" }
      : { text: "Not paid", tone: "pending" };
  }
  if (order.status === "REFUNDED" || (total > 0 && refunded >= total))
    return { text: "Refunded", tone: "active" };
  if (refunded > 0) return { text: "Partly refunded", tone: "active" };
  return { text: "Paid", tone: "success" };
}

/** Where the parcel is. */
export function deliveryLabel(order: BoardOrderInput): BoardLabel {
  const courier = order.courierName ? ` · ${order.courierName}` : "";
  switch (order.status) {
    case "PENDING":
      return { text: "Not placed yet", tone: "pending" };
    case "RESERVED":
    case "CONFIRMED":
    case "PACKED":
      if (order.trackingNumber)
        return { text: `Courier booked${courier}`, tone: "active" };
      if (order.kind === "PREORDER")
        return { text: "Awaiting stock", tone: "pending" };
      return order.status === "PACKED"
        ? { text: "Packed", tone: "active" }
        : { text: "Ready to ship", tone: "problem" };
    case "SHIPPED":
      return { text: `In transit${courier}`, tone: "active" };
    case "OUT_FOR_DELIVERY":
      return { text: "Out for delivery", tone: "active" };
    case "DELIVERED":
      return { text: "Delivered", tone: "success" };
    case "RETURN_REQUESTED":
      return { text: "Return requested", tone: "problem" };
    case "RETURNED":
      return { text: "Returned", tone: "active" };
    case "REFUNDED":
      return { text: "Refunded", tone: "active" };
    case "CANCELLED":
      return { text: "Cancelled", tone: "pending" };
    default:
      return { text: order.status, tone: "pending" };
  }
}

/** The tabs on the Orders page, in order. */
export const ORDER_VIEWS = [
  { id: "to_ship", label: "To ship" },
  { id: "awaiting_stock", label: "Awaiting stock" },
  { id: "in_transit", label: "In transit" },
  { id: "delivered", label: "Delivered" },
  { id: "returns", label: "Returns & refunds" },
  { id: "cancelled", label: "Cancelled" },
  { id: "all", label: "All" },
] as const;
export type OrderViewId = (typeof ORDER_VIEWS)[number]["id"];

const WAITING = ["RESERVED", "CONFIRMED", "PACKED"] as const;

/**
 * Real orders only: open checkouts (still paying) and checkouts nobody paid
 * for live on Abandoned checkouts, not here.
 */
export const REAL_ORDER_WHERE = {
  deletedAt: null,
  status: { not: "PENDING" },
  NOT: UNPAID_CHECKOUT_WHERE,
} satisfies Prisma.OrderWhereInput;

export function orderViewWhere(view: OrderViewId): Prisma.OrderWhereInput {
  switch (view) {
    case "to_ship":
      return { kind: "STANDARD", status: { in: [...WAITING] } };
    case "awaiting_stock":
      return { kind: "PREORDER", status: { in: [...WAITING] } };
    case "in_transit":
      return { status: { in: ["SHIPPED", "OUT_FOR_DELIVERY"] } };
    case "delivered":
      return { status: "DELIVERED" };
    case "returns":
      return { status: { in: ["RETURN_REQUESTED", "RETURNED", "REFUNDED"] } };
    case "cancelled":
      return { status: "CANCELLED" };
    case "all":
      return {};
  }
}

/** Which tab an order with this status and kind falls under. */
export function orderViewOf(status: string, kind: string): OrderViewId | null {
  if ((WAITING as readonly string[]).includes(status))
    return kind === "PREORDER" ? "awaiting_stock" : "to_ship";
  if (status === "SHIPPED" || status === "OUT_FOR_DELIVERY")
    return "in_transit";
  if (status === "DELIVERED") return "delivered";
  if (["RETURN_REQUESTED", "RETURNED", "REFUNDED"].includes(status))
    return "returns";
  if (status === "CANCELLED") return "cancelled";
  return null;
}

/** Tab counts from a groupBy on status and kind over REAL_ORDER_WHERE. */
export function countOrderViews(
  groups: { status: string; kind: string; _count: { _all: number } }[],
): Record<OrderViewId, number> {
  const counts = Object.fromEntries(
    ORDER_VIEWS.map((view) => [view.id, 0]),
  ) as Record<OrderViewId, number>;
  for (const group of groups) {
    const view = orderViewOf(group.status, group.kind);
    if (view) counts[view] += group._count._all;
    counts.all += group._count._all;
  }
  return counts;
}
