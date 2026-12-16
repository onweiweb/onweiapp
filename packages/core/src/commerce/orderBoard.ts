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
  /** Part payment advance (0 or missing otherwise). */
  codAdvance?: Num;
  courierName: string | null;
  trackingNumber: string | null;
  /** Pre-orders: when deliveries start (the campaign's expected ship date). */
  shipsFrom?: Date | null;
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
    const part = order.codAdvance !== undefined && num(order.codAdvance) > 0;
    if (part && !order.paidAt)
      return order.status === "PENDING"
        ? { text: "Waiting for advance", tone: "pending" }
        : { text: "Not paid", tone: "pending" };
    if (order.status === "CANCELLED")
      return part && refunded === 0
        ? { text: "Advance to refund", tone: "problem" }
        : part
          ? { text: "Refunded", tone: "active" }
          : { text: "Nothing to collect", tone: "pending" };
    if (order.status === "REFUNDED" || refunded > 0)
      return { text: "Refunded", tone: "active" };
    if (order.codCollectedAt)
      return { text: "Cash collected", tone: "success" };
    return part
      ? { text: "Part paid, cash due", tone: "pending" }
      : { text: "Cash on delivery, due", tone: "pending" };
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

const SHIP_DAY = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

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
      if (
        order.kind === "PREORDER" &&
        (!order.shipsFrom || order.shipsFrom.getTime() > Date.now())
      )
        return {
          text: order.shipsFrom
            ? `Ships from ${SHIP_DAY.format(order.shipsFrom)}`
            : "Pre-order, ship date not set",
          tone: "pending",
        };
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
  { id: "preorders", label: "Pre-orders" },
  { id: "in_transit", label: "In transit" },
  { id: "delivered", label: "Delivered" },
  { id: "returns", label: "Returns & refunds" },
  { id: "cancelled", label: "Cancelled" },
  { id: "unpaid", label: "Unpaid checkouts" },
  { id: "all", label: "All" },
] as const;
export type OrderViewId = (typeof ORDER_VIEWS)[number]["id"];

const WAITING = ["RESERVED", "CONFIRMED", "PACKED"] as const;

/**
 * Real orders: paid or cash on delivery. Open checkouts (still paying) and
 * checkouts nobody paid for are on the "Unpaid checkouts" tab only.
 */
export const REAL_ORDER_WHERE = {
  deletedAt: null,
  status: { not: "PENDING" },
  NOT: UNPAID_CHECKOUT_WHERE,
} satisfies Prisma.OrderWhereInput;

/** Pre-orders whose deliveries haven't started yet (owner, 2026-12-11). */
function beforeShipDate(now: Date): Prisma.OrderWhereInput {
  return {
    kind: "PREORDER",
    OR: [
      { preorderCampaign: { is: null } },
      { preorderCampaign: { expectedShipDate: null } },
      { preorderCampaign: { expectedShipDate: { gt: now } } },
    ],
  };
}

/** Everything a tab shows, before the page's own search and filters. */
export function orderViewWhere(
  view: OrderViewId,
  now = new Date(),
): Prisma.OrderWhereInput {
  const waiting = { status: { in: [...WAITING] } };
  switch (view) {
    case "to_ship":
      // Normal orders, and pre-orders once their ship date has come.
      return {
        AND: [REAL_ORDER_WHERE, waiting, { NOT: beforeShipDate(now) }],
      };
    case "preorders":
      return { AND: [REAL_ORDER_WHERE, waiting, beforeShipDate(now)] };
    case "in_transit":
      return {
        AND: [
          REAL_ORDER_WHERE,
          { status: { in: ["SHIPPED", "OUT_FOR_DELIVERY"] } },
        ],
      };
    case "delivered":
      return { AND: [REAL_ORDER_WHERE, { status: "DELIVERED" }] };
    case "returns":
      return {
        AND: [
          REAL_ORDER_WHERE,
          { status: { in: ["RETURN_REQUESTED", "RETURNED", "REFUNDED"] } },
        ],
      };
    case "cancelled":
      return { AND: [REAL_ORDER_WHERE, { status: "CANCELLED" }] };
    case "unpaid":
      return {
        deletedAt: null,
        OR: [{ status: "PENDING" }, UNPAID_CHECKOUT_WHERE],
      };
    case "all":
      return REAL_ORDER_WHERE;
  }
}
