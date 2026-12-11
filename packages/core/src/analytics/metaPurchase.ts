import { prisma, type Prisma } from "@onwei/database";
import {
  buildEventPayload,
  metaRequestContext,
  postMetaPayload,
} from "./metaConversions";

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
}

/** The visitor's cookie choice cookie (lib/analytics/consent.ts in web). */
const CONSENT_COOKIE = "onwei_cookie_choice";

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
  };
}

/**
 * Tells Meta an order was confirmed (paid, or cash on delivery accepted).
 * Skips orders whose shopper declined ad cookies, or that have no Meta
 * details. Never throws.
 */
export async function sendMetaPurchase(
  orderId: string,
  deps: { fetch?: typeof fetch; env?: NodeJS.ProcessEnv } = {},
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
        paidAt: true,
        placedAt: true,
        metaAds: true,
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
    const bought = order.items.filter((item) => !item.isFree);
    return await postMetaPayload(
      (code) =>
        buildEventPayload(
          "Purchase",
          {
            eventId: purchaseEventId(order.orderNumber),
            email: order.contactEmail,
            phone: order.contactPhone,
            externalId: order.customerId,
            ip: context.ip,
            userAgent: context.userAgent,
            fbp: context.fbp,
            fbc: context.fbc,
            sourceUrl: context.sourceUrl,
            now: order.paidAt ?? order.placedAt,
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
            },
          },
          code,
        ),
      deps,
    );
  } catch (error) {
    console.error("[meta] purchase failed", error);
    return false;
  }
}
