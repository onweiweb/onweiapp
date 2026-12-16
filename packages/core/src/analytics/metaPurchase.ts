import { prisma, type Prisma } from "@onwei/database";
import { REAL_ORDER_WHERE } from "../commerce/orderBoard";
import { metaRequestContext, splitName } from "./metaConversions";
import { sendMetaEvent, type MetaSendDeps } from "./metaEvents";

// Meta Purchase from our server (owner, 2026-12-11), so ads learn from real
// sales even when the browser pixel is blocked or the tab closed before the
// "order placed" page. The browser sends the same event with the same id
// ("purchase-ONW1021") from that page, and Meta keeps only one.

/** What an order keeps for Meta, saved when it's placed. */
export interface MetaAdsContext {
  fbp: string | null;
  fbc: string | null;
  userAgent: string | null;
  ip: string | null;
  sourceUrl: string | null;
  /** From a browser opened with the staff test link (Meta Test events). */
  test?: boolean;
}

/** The visitor's cookie choice cookie (lib/analytics/consent.ts in web). */
const CONSENT_COOKIE = "onwei_cookie_choice";
/** Set on a browser opened with the staff test link (?meta_test=on). */
export const META_TEST_COOKIE = "onwei_meta_test";

/**
 * Meta details from the checkout request, or null when the shopper tapped
 * Decline on the cookie bar (then Meta hears nothing about the order).
 */
export function metaAdsFromRequest(
  request: Request,
  ip: string | null,
): MetaAdsContext | null {
  const cookies = request.headers.get("cookie") ?? "";
  if (new RegExp(`(?:^|;\\s*)${CONSENT_COOKIE}=denied`).test(cookies))
    return null;
  const context = metaRequestContext(request);
  return {
    fbp: context.fbp?.slice(0, 200) ?? null,
    fbc: context.fbc?.slice(0, 300) ?? null,
    userAgent: context.userAgent?.slice(0, 400) ?? null,
    ip: ip?.slice(0, 64) ?? null,
    sourceUrl: context.sourceUrl?.slice(0, 500) ?? null,
    ...(new RegExp(`(?:^|;\\s*)${META_TEST_COOKIE}=1`).test(cookies)
      ? { test: true }
      : {}),
  };
}

/** The event id shared with the browser for one order's purchase. */
export function purchaseEventId(orderNumber: string): string {
  return `purchase-${orderNumber}`;
}

function contextOf(value: Prisma.JsonValue | null): MetaAdsContext | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const text = (key: string) =>
    typeof v[key] === "string" ? (v[key] as string) : null;
  return {
    fbp: text("fbp"),
    fbc: text("fbc"),
    userAgent: text("userAgent"),
    ip: text("ip"),
    sourceUrl: text("sourceUrl"),
    test: v.test === true,
  };
}

/** The order events Meta hears from our server. */
export type MetaOrderEvent = "Purchase" | "OrderDelivered" | "OrderCancelled";

const EVENT_ID_PREFIX: Record<MetaOrderEvent, string> = {
  Purchase: "purchase",
  OrderDelivered: "delivered",
  OrderCancelled: "cancelled",
};

function addressOf(value: Prisma.JsonValue | null): {
  fullName: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
} {
  const v =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const text = (key: string) =>
    typeof v[key] === "string" && v[key] ? (v[key] as string) : null;
  return {
    fullName: text("fullName"),
    city: text("city"),
    state: text("state"),
    postalCode: text("postalCode"),
    country: text("country"),
  };
}

/**
 * Tells Meta about an order from our server: Purchase when it's confirmed
 * (paid, or cash on delivery accepted), OrderDelivered when the courier
 * delivers it (a real sale for COD), OrderCancelled when it's cancelled or
 * fully refunded. Skips orders whose shopper declined ad cookies, or that
 * have no Meta details. Never throws.
 */
export async function sendMetaOrderEvent(
  orderId: string,
  eventName: MetaOrderEvent,
  deps: MetaSendDeps = {},
): Promise<boolean> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        orderNumber: true,
        customerId: true,
        contactEmail: true,
        contactPhone: true,
        total: true,
        currency: true,
        paymentMethod: true,
        codAdvance: true,
        kind: true,
        paidAt: true,
        placedAt: true,
        deliveredAt: true,
        metaAds: true,
        shippingAddressSnapshot: true,
        items: {
          select: {
            quantity: true,
            unitPrice: true,
            isFree: true,
            productVariant: { select: { productId: true } },
          },
        },
      },
    });
    const context = contextOf(order?.metaAds ?? null);
    if (!order || !context) return false;
    // Delivered and cancelled only follow a sale Meta heard about.
    if (
      eventName !== "Purchase" &&
      !order.paidAt &&
      order.paymentMethod !== "COD"
    )
      return false;
    const bought = order.items.filter((item) => !item.isFree);
    const earlier = await prisma.order.count({
      where: {
        ...REAL_ORDER_WHERE,
        customerId: order.customerId,
        placedAt: { lt: order.placedAt },
      },
    });
    const address = addressOf(order.shippingAddressSnapshot);
    const now =
      eventName === "Purchase"
        ? (order.paidAt ?? order.placedAt)
        : eventName === "OrderDelivered"
          ? (order.deliveredAt ?? new Date())
          : new Date();
    return await sendMetaEvent(
      {
        eventName,
        eventId: `${EVENT_ID_PREFIX[eventName]}-${order.orderNumber}`,
        context,
        // Meta takes events up to 7 days old; a later delivery is sent as now.
        now:
          Date.now() - now.getTime() > 6 * 24 * 60 * 60 * 1000
            ? new Date()
            : now,
        actionSource: eventName === "Purchase" ? "website" : "system_generated",
        user: {
          email: order.contactEmail,
          phone: order.contactPhone,
          ...splitName(address.fullName),
          city: address.city,
          state: address.state,
          zip: address.postalCode,
          country: address.country ?? "IN",
          externalId: order.customerId,
        },
        customData: {
          currency: order.currency,
          value: order.total.toNumber(),
          content_type: "product",
          content_ids: [
            ...new Set(bought.map((i) => i.productVariant.productId)),
          ],
          contents: bought.map((item) => ({
            id: item.productVariant.productId,
            quantity: item.quantity,
            item_price: item.unitPrice.toNumber(),
          })),
          num_items: bought.reduce((n, item) => n + item.quantity, 0),
          order_id: order.orderNumber,
          order_kind: order.kind === "PREORDER" ? "preorder" : "standard",
          payment_method:
            order.paymentMethod !== "COD"
              ? "online"
              : order.codAdvance.gt(0)
                ? "part_cod"
                : "cod",
          customer_type: earlier > 0 ? "returning" : "new",
        },
      },
      deps,
    );
  } catch (error) {
    console.error("[meta] order event failed", eventName, error);
    return false;
  }
}

/** Purchase from our server (see sendMetaOrderEvent). */
export function sendMetaPurchase(
  orderId: string,
  deps: MetaSendDeps = {},
): Promise<boolean> {
  return sendMetaOrderEvent(orderId, "Purchase", deps);
}
