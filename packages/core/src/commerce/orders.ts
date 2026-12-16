import { checkDeliveryPincode } from "../logistics/orderShipments";
import { sendRefundEmail } from "./refundEmail";
import { alertStaff, flagOrder, flagOrderAndAlert } from "./attention";
import { Prisma, prisma } from "@onwei/database";
import { toMinorUnits } from "../catalog/helpers";
import { gstPortion } from "../pricing/engine";
import {
  captureRazorpayPayment,
  createRazorpayOrder,
  createRazorpayRefund,
  fetchRazorpayOrderPayments,
  fetchRazorpayPayment,
  getRazorpayConfig,
  RazorpayError,
  type RazorpayConfig,
  type RazorpayPayment,
} from "../payments/razorpay";
import {
  getCartView,
  removeOrderedItems,
  shopIsPreorderOnly,
  type CartView,
} from "./cart";
import { variantLabelOf } from "./variantLabel";
import { leadImageInclude, leadImageUrl } from "./leadImage";
import { isValidEmail } from "../validation/email";
import { getCustomerIdentity } from "./customerIdentity";
import type { MetaAdsContext } from "../analytics/metaPurchase";
import { getStoreSettings } from "./storeSettings";
import type { PaymentChoice } from "./paymentChoice";

/**
 * Placing and paying for orders. docs/COMMERCE_BUILD_PLAN.md section 10.
 *
 * - The price is worked out again on the server at "Place order". If it
 *   differs from what the customer saw, nothing is created and they are shown
 *   the new total (no surprise money).
 * - Stock and coupon uses are held in the same transaction that creates the
 *   order. Two people can't both take the last item or the last coupon use.
 * - A Razorpay order stays PENDING until payment is confirmed (checkout
 *   handler or webhook, whichever is first; the second does nothing). Unpaid
 *   orders are cancelled after the hold and give stock and uses back.
 */

export const toRupees = (paise: number) =>
  new Prisma.Decimal(paise).dividedBy(100);

export type PlaceOrderResult =
  | {
      ok: true;
      orderId: string;
      orderNumber: string;
      total: number;
      paymentMethod: PaymentChoice;
      /** Paise paid online now (the advance on a part payment). */
      payNow: number;
      razorpay?: {
        keyId: string;
        orderId: string;
        amount: number;
        currency: "INR";
        /** When the stock hold ends: the payment window closes then. */
        holdEndsAt: string;
      };
    }
  | {
      ok: false;
      reason:
        | "NOT_SIGNED_IN"
        | "PREORDER_ONLY"
        | "INSIDERS_ONLY"
        | "EMPTY_CART"
        | "CART_NEEDS_ATTENTION"
        | "ADDRESS_REQUIRED"
        | "EMAIL_REQUIRED"
        | "PIN_NOT_SERVICEABLE"
        | "COD_NOT_AVAILABLE"
        | "COD_NOT_AVAILABLE_HERE"
        | "PRICE_CHANGED"
        | "OUT_OF_STOCK"
        | "COUPON_USED_UP"
        | "PAYMENT_UNAVAILABLE";
      view?: CartView;
    };

class OrderAbort extends Error {
  constructor(readonly reason: "OUT_OF_STOCK" | "COUPON_USED_UP") {
    super(reason);
  }
}

export interface AddressSnapshot {
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export async function nextOrderNumber(
  tx: Prisma.TransactionClient,
): Promise<string> {
  const count = await tx.order.count();
  return `ONW${1001 + count}`;
}

export function isUniqueViolation(error: unknown, field: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    JSON.stringify(error.meta ?? {}).includes(field)
  );
}

/**
 * Cancels this customer's other unpaid orders so they don't hold stock twice,
 * except one that's being paid right now (a payment attempt is open at
 * Razorpay, e.g. UPI waiting for approval in another tab). If Razorpay can't
 * be asked, the order is left alone (audit 2026-12-10).
 */
export async function supersedePendingOrders(
  customerId: string,
  razorpay: RazorpayConfig | null = getRazorpayConfig(),
): Promise<void> {
  const pending = await prisma.order.findMany({
    // Every PENDING order waits for an online payment (full, or a part
    // payment's advance); cash on delivery orders are confirmed at once.
    where: { customerId, status: "PENDING" },
    select: { id: true, razorpayOrderId: true },
  });
  for (const order of pending) {
    if (order.razorpayOrderId) {
      if (!razorpay) continue;
      const attempts = await fetchRazorpayOrderPayments(
        razorpay,
        order.razorpayOrderId,
      ).catch(() => null);
      if (!attempts) continue;
      if (attempts.some((p) => p.status !== "failed")) continue;
    }
    await cancelUnpaidOrder(order.id, "Replaced by a newer checkout");
  }
}

/** Where the shopper came from on the visit they bought in. */
export interface OrderSource {
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmContent?: string | null;
  referrerHost?: string | null;
  landingPage?: string | null;
}

/** Trimmed and capped, empty values left out. */
export function cleanOrderSource(
  source: OrderSource | null | undefined,
): Record<keyof OrderSource, string | null> {
  const clean = (value: string | null | undefined, max = 200) =>
    value?.trim().slice(0, max) || null;
  return {
    utmSource: clean(source?.utmSource),
    utmMedium: clean(source?.utmMedium),
    utmCampaign: clean(source?.utmCampaign),
    utmContent: clean(source?.utmContent),
    referrerHost: clean(source?.referrerHost),
    landingPage: clean(source?.landingPage, 500),
  };
}

export async function placeOrder(input: {
  customerId: string;
  addressId: string;
  paymentMethod: PaymentChoice;
  /** The total the customer saw on the review step, paise. */
  expectedTotal: number;
  razorpay: RazorpayConfig | null;
  /**
   * Where the confirmation and updates go (owner, 2026-12-10). Shown filled
   * in at checkout and editable; required when the account has no email.
   */
  email?: string | null;
  /** Where the shopper came from on this visit (sales by source). */
  source?: OrderSource | null;
  /** Browser details for Meta's Conversions API; null when declined. */
  metaAds?: MetaAdsContext | null;
}): Promise<PlaceOrderResult> {
  // Only orders that never reached Razorpay; the clean-up job checks the
  // rest with Razorpay first (no slow calls here, at checkout).
  await releaseExpiredOrders(new Date(), null);
  if (await shopIsPreorderOnly()) return { ok: false, reason: "PREORDER_ONLY" };

  const identity = await getCustomerIdentity(input.customerId);
  if (!identity || (!identity.email && !identity.phone)) {
    return { ok: false, reason: "NOT_SIGNED_IN" };
  }
  const typedEmail = input.email?.trim().toLowerCase() || null;
  if (typedEmail && !isValidEmail(typedEmail))
    return { ok: false, reason: "EMAIL_REQUIRED" };
  const contactEmail = typedEmail ?? identity.email;
  if (!contactEmail) return { ok: false, reason: "EMAIL_REQUIRED" };
  await rememberCheckoutEmail(input.customerId, contactEmail);
  const address = await prisma.address.findFirst({
    where: {
      id: input.addressId,
      customerId: input.customerId,
      deletedAt: null,
    },
  });
  if (!address) return { ok: false, reason: "ADDRESS_REQUIRED" };
  // Null when iThink can't tell us: the order goes ahead.
  const service = await checkDeliveryPincode(address.postalCode);
  if (service && !service.deliverable) {
    return { ok: false, reason: "PIN_NOT_SERVICEABLE" };
  }
  if (input.paymentMethod !== "RAZORPAY" && service && !service.cod) {
    return { ok: false, reason: "COD_NOT_AVAILABLE_HERE" };
  }

  await supersedePendingOrders(input.customerId, input.razorpay);

  const settings = await getStoreSettings();
  const view = await getCartView(
    { customerId: input.customerId },
    { paymentMethod: input.paymentMethod },
  );
  if (view.lines.length === 0) return { ok: false, reason: "EMPTY_CART", view };
  if (view.insidersOnly) return { ok: false, reason: "INSIDERS_ONLY", view };
  if (!view.canCheckout)
    return { ok: false, reason: "CART_NEEDS_ATTENTION", view };
  const preorder = view.preorder;
  // Each cash option is switched on per order type (owner, 2026-12-16).
  const cashProblem =
    input.paymentMethod === "COD"
      ? view.cash.cod
      : input.paymentMethod === "PART_COD"
        ? view.cash.partCod
        : null;
  if (cashProblem) return { ok: false, reason: "COD_NOT_AVAILABLE", view };
  if (input.paymentMethod !== "COD" && !input.razorpay) {
    return { ok: false, reason: "PAYMENT_UNAVAILABLE", view };
  }
  if (view.pricing.total !== input.expectedTotal) {
    return { ok: false, reason: "PRICE_CHANGED", view };
  }

  const pricing = view.pricing;
  const lines = view.lines.filter((line) => line.issue === null);
  const snapshot: AddressSnapshot = {
    fullName: address.fullName,
    phone: address.phone,
    line1: address.line1,
    line2: address.line2,
    city: address.city,
    state: address.state,
    postalCode: address.postalCode,
    country: address.country,
  };
  // Full cash on delivery is confirmed at once. Part payment waits for its
  // advance online, like a normal online order, then ships as COD.
  const isCod = input.paymentMethod === "COD";
  const isPartCod = input.paymentMethod === "PART_COD";
  const payNow = view.payNow;
  const now = new Date();
  const holdUntil = new Date(
    now.getTime() + settings.paymentHoldMinutes * 60 * 1000,
  );
  const insiderDiscount = pricing.discounts
    .filter((d) => d.kind === "INSIDER")
    .reduce((sum, d) => sum + d.amount, 0);

  let order: { id: string; orderNumber: string } | null = null;
  for (let attempt = 0; attempt < 3 && !order; attempt++) {
    try {
      order = await prisma.$transaction(
        async (tx) => {
          // 1. Hold stock, line by line, from a warehouse that has enough.
          const warehouses = new Map<string, string>();
          for (const line of lines) {
            const rows = await tx.$queryRaw<
              { id: string; warehouseId: string }[]
            >`
              UPDATE "Inventory" SET "quantityReserved" = "quantityReserved" + ${line.quantity}
              WHERE "id" = (
                SELECT "id" FROM "Inventory"
                WHERE "productVariantId" = ${line.variantId}
                  AND "quantityOnHand" - "quantityReserved" >= ${line.quantity}
                ORDER BY "quantityOnHand" - "quantityReserved" DESC
                LIMIT 1
                FOR UPDATE
              )
              AND "quantityOnHand" - "quantityReserved" >= ${line.quantity}
              RETURNING "id", "warehouseId"`;
            const row = rows[0];
            if (!row) throw new OrderAbort("OUT_OF_STOCK");
            warehouses.set(line.variantId, row.warehouseId);
          }

          // 1b. Free items from coupons: held if in stock, otherwise left
          // out (the order still goes through).
          const freeLines: {
            variantId: string;
            quantity: number;
            warehouseId: string;
            reason: string;
          }[] = [];
          // A pre-order's gifts (lap mystery box, Insider gift) count the
          // same way: held if in stock, otherwise flagged for staff.
          const extras = preorder
            ? preorder.gifts.map((gift) => ({
                variantId: gift.variantId,
                quantity: gift.quantity,
                reason: gift.reason,
                available: true,
              }))
            : pricing.freeItems.map((free) => ({
                variantId: free.variantId,
                quantity: free.quantity,
                reason: `Free with ${free.code}`,
                available: free.available,
              }));
          let missingGifts = 0;
          for (const free of extras) {
            if (!free.available) continue;
            const rows = await tx.$queryRaw<{ warehouseId: string }[]>`
              UPDATE "Inventory" SET "quantityReserved" = "quantityReserved" + ${free.quantity}
              WHERE "id" = (
                SELECT "id" FROM "Inventory"
                WHERE "productVariantId" = ${free.variantId}
                  AND "quantityOnHand" - "quantityReserved" >= ${free.quantity}
                ORDER BY "quantityOnHand" - "quantityReserved" DESC
                LIMIT 1
                FOR UPDATE
              )
              AND "quantityOnHand" - "quantityReserved" >= ${free.quantity}
              RETURNING "warehouseId"`;
            if (rows[0])
              freeLines.push({
                variantId: free.variantId,
                quantity: free.quantity,
                warehouseId: rows[0].warehouseId,
                reason: free.reason,
              });
            else missingGifts++;
          }
          const freeVariants = freeLines.length
            ? await tx.productVariant.findMany({
                where: { id: { in: freeLines.map((f) => f.variantId) } },
                include: leadImageInclude,
              })
            : [];

          // 2. Hold coupon uses, re-checking limits under a row lock.
          const couponDiscounts = pricing.discounts.filter((d) => d.couponId);
          for (const discount of couponDiscounts) {
            const locked = await tx.$queryRaw<
              { usageLimit: number | null; perCustomerLimit: number | null }[]
            >`SELECT "usageLimit", "perCustomerLimit" FROM "Coupon" WHERE "id" = ${discount.couponId} FOR UPDATE`;
            const coupon = locked[0];
            if (!coupon) throw new OrderAbort("COUPON_USED_UP");
            if (coupon.usageLimit !== null) {
              const used = await tx.couponRedemption.count({
                where: {
                  couponId: discount.couponId!,
                  status: { in: ["RESERVED", "CONFIRMED"] },
                },
              });
              if (used >= coupon.usageLimit)
                throw new OrderAbort("COUPON_USED_UP");
            }
            if (coupon.perCustomerLimit !== null) {
              const or: Prisma.CouponRedemptionWhereInput[] = [
                { customerId: identity.id },
              ];
              if (identity.email) or.push({ customerEmail: identity.email });
              if (identity.phone) or.push({ customerPhone: identity.phone });
              const mine = await tx.couponRedemption.count({
                where: {
                  couponId: discount.couponId!,
                  status: { in: ["RESERVED", "CONFIRMED"] },
                  OR: or,
                },
              });
              if (mine >= coupon.perCustomerLimit)
                throw new OrderAbort("COUPON_USED_UP");
            }
          }

          // 3. The order, with every price and discount as it is now.
          const orderNumber = await nextOrderNumber(tx);
          const created = await tx.order.create({
            data: {
              orderNumber,
              customerId: identity.id,
              status: isCod ? "CONFIRMED" : "PENDING",
              paymentMethod: isCod || isPartCod ? "COD" : "RAZORPAY",
              codAdvance: toRupees(isPartCod ? payNow : 0),
              ...(preorder
                ? {
                    kind: "PREORDER" as const,
                    preorderCampaignId: preorder.campaignId,
                    preorderTierLabel: preorder.tierLabel,
                  }
                : {}),
              ...(preorder && missingGifts
                ? {
                    needsAttention: `${missingGifts} free item${missingGifts === 1 ? " is" : "s are"} out of stock for this pre-order. Restock or tell the customer.`,
                  }
                : {}),
              subtotal: toRupees(pricing.subtotal),
              discountTotal: toRupees(pricing.discountTotal),
              insiderDiscount: toRupees(insiderDiscount),
              shippingTotal: toRupees(pricing.shippingFee),
              codFee: toRupees(pricing.codFee),
              taxTotal: toRupees(
                lines.reduce(
                  (sum, line) =>
                    sum + gstPortion(line.total, line.gstRate ?? 0),
                  0,
                ),
              ),
              total: toRupees(pricing.total),
              shippingAddressId: address.id,
              billingAddressId: address.id,
              shippingAddressSnapshot:
                snapshot as unknown as Prisma.InputJsonValue,
              contactEmail,
              contactPhone: identity.phone ?? (address.phone || null),
              ...cleanOrderSource(input.source),
              ...(input.metaAds
                ? {
                    metaAds: input.metaAds as unknown as Prisma.InputJsonValue,
                  }
                : {}),
              couponCode: couponDiscounts.map((d) => d.code).join(", ") || null,
              reservationExpiresAt: isCod ? null : holdUntil,
              items: {
                create: [
                  ...freeLines.flatMap((free) => {
                    const variant = freeVariants.find(
                      (v) => v.id === free.variantId,
                    );
                    if (!variant) return [];
                    return [
                      {
                        productVariantId: variant.id,
                        quantity: free.quantity,
                        unitPrice: toRupees(0),
                        totalAmount: toRupees(0),
                        productName: variant.product.name,
                        variantLabel: variantLabelOf(variant.attributes),
                        sku: variant.sku,
                        // The gift's photo, so order pages and emails show it.
                        imageUrl: leadImageUrl(variant),
                        isReturnable: false,
                        isFree: true,
                        freeReason: free.reason,
                        warehouseId: free.warehouseId,
                      },
                    ];
                  }),
                  ...lines.map((line) => ({
                    productVariantId: line.variantId,
                    quantity: line.quantity,
                    unitPrice: toRupees(line.unitPrice),
                    discountAmount: toRupees(line.discount),
                    taxAmount: toRupees(
                      gstPortion(line.total, line.gstRate ?? 0),
                    ),
                    totalAmount: toRupees(line.total),
                    productName: line.productName,
                    variantLabel: line.variantLabel,
                    sku: line.sku,
                    imageUrl: line.imageUrl,
                    gstRate:
                      line.gstRate === null
                        ? null
                        : new Prisma.Decimal(line.gstRate),
                    isReturnable: line.isReturnable,
                    wasOnSale:
                      line.compareAtPrice !== null &&
                      line.compareAtPrice > line.unitPrice,
                    warehouseId: warehouses.get(line.variantId) ?? null,
                  })),
                ],
              },
              discounts: {
                create: pricing.discounts.map((d) => ({
                  kind: d.kind,
                  couponId: d.couponId,
                  code: d.code,
                  label: d.label,
                  amount: toRupees(d.amount),
                  freeShipping: d.freeShipping,
                })),
              },
              statusHistory: {
                create: [
                  {
                    status: "PENDING",
                    note: isCod
                      ? "Cash on delivery"
                      : isPartCod
                        ? `Part payment, waiting for the ₹${(payNow / 100).toLocaleString("en-IN")} advance`
                        : preorder
                          ? "Pre-order, waiting for payment"
                          : "Waiting for payment",
                    changedBy: "customer",
                  },
                  ...(isCod
                    ? [
                        {
                          status: "CONFIRMED" as const,
                          note: "Cash on delivery order placed",
                          changedBy: "system",
                        },
                      ]
                    : []),
                ],
              },
            },
            select: { id: true, orderNumber: true },
          });

          for (const discount of couponDiscounts) {
            await tx.couponRedemption.create({
              data: {
                couponId: discount.couponId!,
                orderId: created.id,
                customerId: identity.id,
                customerEmail: identity.email,
                customerPhone: identity.phone,
                discountAmount: toRupees(discount.amount),
                status: isCod ? "CONFIRMED" : "RESERVED",
              },
            });
          }

          // 4. Cash on delivery is a sale straight away.
          if (isCod) {
            await convertHoldToSale(tx, created.id);
            await removeOrderedItems(
              identity.id,
              lines.map((l) => l.variantId),
              tx,
            );
          }
          return created;
        },
        { timeout: 20_000, maxWait: 10_000 },
      );
    } catch (error) {
      if (error instanceof OrderAbort) {
        return {
          ok: false,
          reason: error.reason,
          view: await getCartView(
            { customerId: input.customerId },
            { paymentMethod: input.paymentMethod },
          ),
        };
      }
      if (isUniqueViolation(error, "orderNumber")) continue;
      throw error;
    }
  }
  if (!order) throw new Error("Could not create the order");

  if (isCod) {
    return {
      ok: true,
      orderId: order.id,
      orderNumber: order.orderNumber,
      total: pricing.total,
      paymentMethod: "COD",
      payNow: 0,
    };
  }

  try {
    const rzp = await createRazorpayOrder(input.razorpay!, {
      amountPaise: payNow,
      receipt: order.orderNumber,
      // Shown in Razorpay's dashboard and search, so a payment can be
      // matched to the order and customer there (owner, 2026-12-10).
      notes: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        name: address.fullName.slice(0, 250),
        email: (contactEmail ?? "").slice(0, 250),
        phone: (address.phone || identity.phone || "").slice(0, 250),
      },
    });
    await prisma.order.update({
      where: { id: order.id },
      data: { razorpayOrderId: rzp.id },
    });
    return {
      ok: true,
      orderId: order.id,
      orderNumber: order.orderNumber,
      total: pricing.total,
      paymentMethod: input.paymentMethod,
      payNow,
      razorpay: {
        keyId: input.razorpay!.keyId,
        orderId: rzp.id,
        amount: payNow,
        currency: "INR",
        holdEndsAt: holdUntil.toISOString(),
      },
    };
  } catch (error) {
    console.error("[orders] razorpay order failed", error);
    await cancelUnpaidOrder(order.id, "Payment could not be started");
    return { ok: false, reason: "PAYMENT_UNAVAILABLE", view };
  }
}

/** Held stock becomes sold stock, with a SALE log per line. */
export async function convertHoldToSale(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<void> {
  const items = await tx.orderItem.findMany({
    where: { orderId },
    include: { productVariant: { select: { sku: true } } },
  });
  for (const item of items) {
    if (!item.warehouseId) continue;
    await tx.$executeRaw`
      UPDATE "Inventory"
      SET "quantityOnHand" = "quantityOnHand" - ${item.quantity},
          "quantityReserved" = GREATEST("quantityReserved" - ${item.quantity}, 0)
      WHERE "productVariantId" = ${item.productVariantId} AND "warehouseId" = ${item.warehouseId}`;
    await tx.inventoryLog.create({
      data: {
        productVariantId: item.productVariantId,
        variantSku: item.productVariant.sku,
        changeQty: -item.quantity,
        reason: "SALE",
        actorType: "SYSTEM",
      },
    });
  }
}

export async function releaseHold(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<void> {
  const items = await tx.orderItem.findMany({ where: { orderId } });
  for (const item of items) {
    if (!item.warehouseId) continue;
    await tx.$executeRaw`
      UPDATE "Inventory"
      SET "quantityReserved" = GREATEST("quantityReserved" - ${item.quantity}, 0)
      WHERE "productVariantId" = ${item.productVariantId} AND "warehouseId" = ${item.warehouseId}`;
  }
  await tx.couponRedemption.updateMany({
    where: { orderId, status: "RESERVED" },
    data: { status: "RELEASED" },
  });
}

/** Cancels an order still waiting for payment; gives stock and uses back. */
export async function cancelUnpaidOrder(
  orderId: string,
  reason: string,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: "PENDING" },
      data: {
        status: "CANCELLED",
        cancelReason: reason,
        reservationExpiresAt: null,
      },
    });
    if (claimed.count === 0) return false;
    await releaseHold(tx, orderId);
    await tx.orderStatusHistory.create({
      data: { orderId, status: "CANCELLED", note: reason, changedBy: "system" },
    });
    return true;
  });
}

/**
 * Cancels unpaid orders whose hold has run out. Safe to call often.
 *
 * Before cancelling, Razorpay is asked whether the order was paid after all
 * (audit 2026-12-10: a customer could pay and close the tab while our webhook
 * missed it). A paid one is confirmed instead. If Razorpay can't be asked,
 * the order waits for the next run, for up to a day, then is cancelled.
 */
export async function releaseExpiredOrders(
  now: Date = new Date(),
  razorpay: RazorpayConfig | null = getRazorpayConfig(),
): Promise<number> {
  return (await releaseExpiredOrdersDetailed(now, razorpay)).released;
}

/** The same, also listing orders the check found paid (to email and ship). */
export async function releaseExpiredOrdersDetailed(
  now: Date = new Date(),
  razorpay: RazorpayConfig | null = getRazorpayConfig(),
): Promise<{ released: number; confirmed: string[] }> {
  const confirmed: string[] = [];
  const expired = await prisma.order.findMany({
    where: {
      // Online orders and part payment advances (COD orders are never PENDING).
      status: "PENDING",
      reservationExpiresAt: { lt: now },
    },
    select: { id: true, razorpayOrderId: true, reservationExpiresAt: true },
    take: 50,
  });
  let released = 0;
  for (const order of expired) {
    // Without Razorpay keys a paid-but-unreported order can't be told apart
    // from an unpaid one: leave it for the clean-up job, which has them.
    if (!razorpay && order.razorpayOrderId) continue;
    if (razorpay && order.razorpayOrderId) {
      let attempts: RazorpayPayment[];
      try {
        attempts = await fetchRazorpayOrderPayments(
          razorpay,
          order.razorpayOrderId,
        );
      } catch (error) {
        console.error("[orders] couldn't check payments before release", error);
        const dayOld =
          (order.reservationExpiresAt?.getTime() ?? 0) <
          now.getTime() - 24 * 60 * 60 * 1000;
        if (!dayOld) continue;
        attempts = [];
      }
      const paid = attempts.find(
        (p) => p.status === "captured" || p.status === "authorized",
      );
      if (paid) {
        const result = await confirmRazorpayPayment({
          razorpayOrderId: order.razorpayOrderId,
          paymentId: paid.id,
          razorpay,
        });
        if (result.ok && "status" in result && result.status === "CONFIRMED")
          confirmed.push(order.id);
        continue;
      }
    }
    if (await cancelUnpaidOrder(order.id, "Payment not completed in time"))
      released++;
  }
  return { released, confirmed };
}

export type MarkPaidResult =
  | {
      ok: true;
      status: "CONFIRMED" | "ALREADY_CONFIRMED";
      orderId: string;
      orderNumber: string;
    }
  /**
   * Paid, but the order was already closed (cancelled after the hold ran
   * out) or already paid by a different payment. Never refunded by itself:
   * staff check it and refund from the order page (owner, 2026-12-10).
   */
  | { ok: true; status: "NEEDS_REVIEW"; orderId: string; orderNumber: string }
  | { ok: false; reason: "NOT_FOUND" | "AMOUNT_MISMATCH" };

/**
 * A captured Razorpay payment. Called by the checkout handler and by the
 * webhook; whichever comes second finds the payment already recorded and
 * changes nothing (the order row is locked while a payment is recorded).
 * Paid after the hold expired, or paid twice by a different payment: the
 * order is flagged for staff, who check and refund. Nothing is refunded
 * automatically (owner, 2026-12-10, after the same payment was refunded).
 */
/**
 * Which order a Razorpay order pays for, and what it should pay: its total,
 * or the advance on a part payment order.
 */
async function paymentTarget(razorpayOrderId: string) {
  const order = await prisma.order.findFirst({
    where: { razorpayOrderId },
    select: {
      id: true,
      orderNumber: true,
      total: true,
      status: true,
      customerId: true,
      paymentMethod: true,
      codAdvance: true,
    },
  });
  if (!order) return null;
  return {
    order,
    expected: onlineAmountOf(order),
    partCod: order.paymentMethod === "COD",
    waitingStatus: "PENDING",
  } as const;
}

/** Paise a PENDING order asks online: the total, or a part payment's advance. */
function onlineAmountOf(order: {
  paymentMethod: "RAZORPAY" | "COD";
  total: Prisma.Decimal;
  codAdvance: Prisma.Decimal;
}): number {
  return order.paymentMethod === "COD"
    ? toMinorUnits(order.codAdvance)
    : toMinorUnits(order.total);
}

export async function markOrderPaid(input: {
  razorpayOrderId: string;
  paymentId: string;
  amountPaise: number;
  method?: string | null;
  razorpay: RazorpayConfig | null;
}): Promise<MarkPaidResult> {
  const target = await paymentTarget(input.razorpayOrderId);
  if (!target) return { ok: false, reason: "NOT_FOUND" };
  const { order } = target;

  // Amount first: a payment that doesn't match the order never confirms it,
  // however often it's reported (audit 2026-12-10).
  if (input.amountPaise !== target.expected) {
    const note =
      "A payment came in for a different amount than the order asked for online. Check it in Razorpay before shipping, and refund or ask for the difference.";
    const added = await prisma.$transaction(async (tx) => {
      await upsertPayment(tx, order.id, input, "SUCCESS");
      return flagOrder(tx, order.id, note);
    });
    if (added) await alertStaff(order.id, note);
    return { ok: false, reason: "AMOUNT_MISMATCH" };
  }

  const existing = await prisma.payment.findUnique({
    where: {
      provider_providerPaymentId: {
        provider: "razorpay",
        providerPaymentId: input.paymentId,
      },
    },
  });
  if (existing?.status === "SUCCESS" || existing?.status === "REFUNDED") {
    return {
      ok: true,
      status: "ALREADY_CONFIRMED",
      orderId: order.id,
      orderNumber: order.orderNumber,
    };
  }

  // The browser (checkout) and Razorpay's webhook report the same payment at
  // nearly the same moment. Lock the order so they run one after the other,
  // then look again: whoever comes second finds this payment recorded and
  // stops. Before this lock (fixed 2026-12-10) the second one saw a
  // confirmed order, took it for a second payment and refunded the only one.
  let reviewNote: string | null = null;
  const outcome = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${order.id} FOR UPDATE`;
    const recorded = await tx.payment.findUnique({
      where: {
        provider_providerPaymentId: {
          provider: "razorpay",
          providerPaymentId: input.paymentId,
        },
      },
      select: { status: true },
    });
    if (recorded?.status === "SUCCESS" || recorded?.status === "REFUNDED")
      return "ALREADY" as const;
    await upsertPayment(tx, order.id, input, "SUCCESS");
    const claimed = await tx.order.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: {
        status: "CONFIRMED",
        paidAt: new Date(),
        reservationExpiresAt: null,
      },
    });
    if (claimed.count === 1) {
      await convertHoldToSale(tx, order.id);
      await tx.couponRedemption.updateMany({
        where: { orderId: order.id, status: "RESERVED" },
        data: { status: "CONFIRMED" },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: "CONFIRMED",
          note: target.partCod
            ? "Advance paid online, the rest is cash on delivery"
            : "Paid online",
          changedBy: "system",
        },
      });
      const items = await tx.orderItem.findMany({
        where: { orderId: order.id },
        select: { productVariantId: true },
      });
      await removeOrderedItems(
        order.customerId,
        items.map((i) => i.productVariantId),
        tx,
      );
      return "CONFIRMED" as const;
    }
    // A real second payment, or one after the order closed: money kept,
    // flagged for staff, never refunded automatically.
    const current = await tx.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { status: true },
    });
    reviewNote =
      current.status === "CANCELLED"
        ? `Paid after the order was cancelled (payment ${input.paymentId}). The customer has been charged: refund it from this page, or call them if they still want it.`
        : `This order was paid twice (second payment ${input.paymentId}). Check in Razorpay, then refund the extra payment from this page.`;
    if (!(await flagOrder(tx, order.id, reviewNote))) reviewNote = null;
    return "REVIEW" as const;
  });
  if (outcome === "REVIEW" && reviewNote)
    await alertStaff(order.id, reviewNote);

  if (outcome === "ALREADY") {
    return {
      ok: true,
      status: "ALREADY_CONFIRMED",
      orderId: order.id,
      orderNumber: order.orderNumber,
    };
  }
  if (outcome === "CONFIRMED") {
    return {
      ok: true,
      status: outcome,
      orderId: order.id,
      orderNumber: order.orderNumber,
    };
  }
  return {
    ok: true,
    status: "NEEDS_REVIEW",
    orderId: order.id,
    orderNumber: order.orderNumber,
  };
}

async function upsertPayment(
  tx: Prisma.TransactionClient,
  orderId: string,
  input: {
    razorpayOrderId: string;
    paymentId: string;
    amountPaise: number;
    method?: string | null;
  },
  status: "SUCCESS" | "FAILED",
  errorReason?: string,
): Promise<void> {
  await tx.payment.upsert({
    where: {
      provider_providerPaymentId: {
        provider: "razorpay",
        providerPaymentId: input.paymentId,
      },
    },
    create: {
      orderId,
      provider: "razorpay",
      providerPaymentId: input.paymentId,
      providerOrderId: input.razorpayOrderId,
      amount: toRupees(input.amountPaise),
      status,
      method: input.method ?? null,
      errorReason: errorReason ?? null,
    },
    update:
      status === "SUCCESS"
        ? { status, method: input.method ?? undefined, errorReason: null }
        : {},
  });
}

/** A failed attempt. The order stays open so the customer can try again. */
export async function markPaymentFailed(input: {
  razorpayOrderId: string;
  paymentId: string;
  amountPaise: number;
  method?: string | null;
  reason?: string | null;
}): Promise<void> {
  const target = await paymentTarget(input.razorpayOrderId);
  if (!target) return;
  await prisma.$transaction(async (tx) => {
    await upsertPayment(
      tx,
      target.order.id,
      input,
      "FAILED",
      input.reason ?? undefined,
    );
  });
}

export type RefundResult =
  | { ok: true; refundId: string; status: "PENDING" | "PROCESSED" }
  | {
      ok: false;
      reason:
        | "TOO_MUCH"
        | "NOT_PAID"
        | "PAYMENT_UNAVAILABLE"
        | "PROVIDER_ERROR"
        | "ALREADY_REFUNDED";
      message?: string;
    };

interface RefundSlice {
  refundRowId: string;
  paymentRowId: string;
  providerPaymentId: string;
  amountPaise: number;
  /** The payment was fully refunded by this slice. */
  emptied: boolean;
}

/**
 * Refunds money from an order's Razorpay payments and records it (owner,
 * 2026-12-10 audit). Safe against double clicks, two staff at once and a
 * crash halfway:
 *
 * 1. With the order row locked, the money is reserved: a PENDING refund row
 *    is written and the payment's refunded amount goes up, so a second
 *    request sees less left and stops. A return can only be refunded once.
 * 2. Razorpay is asked to refund each slice.
 * 3. The refund row gets Razorpay's id and status. If Razorpay refuses, the
 *    reservation is undone and the refund row is marked FAILED.
 *
 * The refund comes from the payments that still have money left, oldest
 * first, so an order paid again after a mistaken refund (or paid twice)
 * refunds from the right payment.
 */
export async function refundPayment(input: {
  orderId: string;
  paymentId?: string;
  amountPaise: number;
  note: string;
  razorpay: RazorpayConfig | null;
  staffUserId: string | null;
  returnRequestId?: string;
}): Promise<RefundResult> {
  if (!input.razorpay) return { ok: false, reason: "PAYMENT_UNAVAILABLE" };
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0)
    return { ok: false, reason: "TOO_MUCH" };

  type Reserve =
    | { ok: true; slices: RefundSlice[] }
    | { ok: false; reason: "TOO_MUCH" | "NOT_PAID" | "ALREADY_REFUNDED" };
  const reserved: Reserve = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${input.orderId} FOR UPDATE`;
    if (input.returnRequestId) {
      const done = await tx.refund.count({
        where: {
          returnRequestId: input.returnRequestId,
          status: { in: ["PENDING", "PROCESSED"] },
        },
      });
      if (done > 0) return { ok: false, reason: "ALREADY_REFUNDED" as const };
    }
    const payments = await tx.payment.findMany({
      where: {
        orderId: input.orderId,
        provider: "razorpay",
        status: { in: ["SUCCESS", "REFUNDED"] },
        ...(input.paymentId ? { providerPaymentId: input.paymentId } : {}),
      },
      orderBy: { createdAt: "asc" },
    });
    if (payments.length === 0)
      return { ok: false, reason: "NOT_PAID" as const };
    const withLeft = payments
      .map((payment) => ({
        payment,
        left:
          toMinorUnits(payment.amount) - toMinorUnits(payment.refundedAmount),
      }))
      .filter((entry) => entry.left > 0);
    const total = withLeft.reduce((sum, entry) => sum + entry.left, 0);
    if (input.amountPaise > total)
      return { ok: false, reason: "TOO_MUCH" as const };

    const slices: RefundSlice[] = [];
    let remaining = input.amountPaise;
    for (const { payment, left } of withLeft) {
      if (remaining <= 0) break;
      const take = Math.min(left, remaining);
      remaining -= take;
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          refundedAmount: { increment: toRupees(take) },
          status: take === left ? "REFUNDED" : payment.status,
        },
      });
      const row = await tx.refund.create({
        data: {
          orderId: input.orderId,
          paymentId: payment.id,
          returnRequestId: input.returnRequestId ?? null,
          amount: toRupees(take),
          method: "RAZORPAY",
          status: "PENDING",
          note: input.note,
          createdByStaffId: input.staffUserId,
        },
      });
      slices.push({
        refundRowId: row.id,
        paymentRowId: payment.id,
        providerPaymentId: payment.providerPaymentId,
        amountPaise: take,
        emptied: take === left,
      });
    }
    return { ok: true as const, slices };
  });
  if (!reserved.ok) return { ok: false, reason: reserved.reason };

  let firstRefund: { id: string; status: "PENDING" | "PROCESSED" } | null =
    null;
  let failure: string | undefined;
  for (const slice of reserved.slices) {
    try {
      const refund = await createRazorpayRefund(input.razorpay, {
        paymentId: slice.providerPaymentId,
        amountPaise: slice.amountPaise,
        notes: { orderId: input.orderId, refundId: slice.refundRowId },
      });
      const status = refund.status === "processed" ? "PROCESSED" : "PENDING";
      await prisma.refund.update({
        where: { id: slice.refundRowId },
        data: {
          providerRefundId: refund.id,
          status,
          processedAt: status === "PROCESSED" ? new Date() : null,
        },
      });
      firstRefund ??= { id: slice.refundRowId, status };
      // Staff and customer refunds tell the customer (a cancel's refund is
      // folded into its cancellation email, see refundEmail.ts).
      await sendRefundEmail(slice.refundRowId);
    } catch (error) {
      console.error("[orders] refund failed", error);
      failure = error instanceof RazorpayError ? error.message : undefined;
      await undoRefundReservation(
        slice,
        failure ?? "Razorpay didn't accept it",
      );
    }
  }
  if (!firstRefund || failure !== undefined) {
    if (firstRefund) {
      // Some of it went through; the rest needs a person.
      await flagOrderAndAlert(
        input.orderId,
        `Only part of a refund went through (${failure ?? "Razorpay error"}). Check the payments and refund the rest from Razorpay.`,
      );
    }
    return { ok: false, reason: "PROVIDER_ERROR", message: failure };
  }
  return { ok: true, refundId: firstRefund.id, status: firstRefund.status };
}

/** Puts money back as refundable after Razorpay refused a refund. */
async function undoRefundReservation(
  slice: { refundRowId: string; paymentRowId: string; amountPaise: number },
  reason: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const marked = await tx.refund.updateMany({
      where: { id: slice.refundRowId, status: { not: "FAILED" } },
      data: { status: "FAILED", note: `Not sent: ${reason}`.slice(0, 500) },
    });
    if (marked.count === 0) return;
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: slice.paymentRowId },
    });
    const refunded = Math.max(
      0,
      toMinorUnits(payment.refundedAmount) - slice.amountPaise,
    );
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        refundedAmount: toRupees(refunded),
        status: payment.status === "REFUNDED" ? "SUCCESS" : payment.status,
      },
    });
  });
}

/**
 * Razorpay webhook: a refund finished, or failed. A failed refund puts the
 * money back as refundable on the payment, flags the order and tells staff
 * (the customer was told it was on its way).
 */
export async function markRefundStatus(
  providerRefundId: string,
  status: "PROCESSED" | "FAILED",
): Promise<void> {
  if (status === "PROCESSED") {
    await prisma.refund.updateMany({
      where: { providerRefundId, status: { not: "FAILED" } },
      data: { status, processedAt: new Date() },
    });
    return;
  }
  const refund = await prisma.refund.findUnique({
    where: { providerRefundId },
    select: { id: true, orderId: true, paymentId: true, amount: true },
  });
  if (!refund?.paymentId) {
    await prisma.refund.updateMany({
      where: { providerRefundId },
      data: { status: "FAILED" },
    });
    return;
  }
  await undoRefundReservation(
    {
      refundRowId: refund.id,
      paymentRowId: refund.paymentId,
      amountPaise: toMinorUnits(refund.amount),
    },
    "Razorpay reported the refund failed",
  );
  await flagOrderAndAlert(
    refund.orderId,
    `A refund of ${(toMinorUnits(refund.amount) / 100).toLocaleString("en-IN")} rupees failed at Razorpay. The money is still with us: refund it again from this page and tell the customer.`,
  );
}

/**
 * A retry gets at least this long to pay. UPI needs time to switch to the
 * bank app and approve; near the end of the hold the payment window had
 * shrunk to a minute (owner, 2026-12-11).
 */
export const MIN_RETRY_PAYMENT_MS = 6 * 60 * 1000;

/**
 * The hold end to use for a retry: unchanged when enough time is left,
 * otherwise topped up to MIN_RETRY_PAYMENT_MS from now. Null when the hold
 * has already ended (no retry then).
 */
export function retryHoldEnd(current: Date, now: Date): Date | null {
  if (current.getTime() <= now.getTime()) return null;
  const floor = now.getTime() + MIN_RETRY_PAYMENT_MS;
  return current.getTime() >= floor ? current : new Date(floor);
}

/** For "Try payment again": the open Razorpay order, if still within the hold. */
export async function getRetryPayment(
  customerId: string,
  orderNumber: string,
  razorpay: RazorpayConfig | null,
): Promise<{
  keyId: string;
  orderId: string;
  amount: number;
  orderNumber: string;
  holdEndsAt: string | null;
} | null> {
  if (!razorpay) return null;
  const order = await prisma.order.findFirst({
    where: {
      customerId,
      orderNumber,
      status: "PENDING",
    },
    select: {
      id: true,
      razorpayOrderId: true,
      total: true,
      paymentMethod: true,
      codAdvance: true,
      reservationExpiresAt: true,
      orderNumber: true,
    },
  });
  if (!order?.razorpayOrderId) return null;
  let holdEndsAt = order.reservationExpiresAt;
  if (holdEndsAt) {
    const next = retryHoldEnd(holdEndsAt, new Date());
    if (!next) return null;
    if (next.getTime() !== holdEndsAt.getTime()) {
      // Compare-and-set on the old hold, so a clean-up that just cancelled
      // the order (or another retry) wins and nothing is reopened.
      const updated = await prisma.order.updateMany({
        where: {
          id: order.id,
          status: "PENDING",
          reservationExpiresAt: holdEndsAt,
        },
        data: { reservationExpiresAt: next },
      });
      if (updated.count === 0) return null;
      holdEndsAt = next;
    }
  }
  return {
    keyId: razorpay.keyId,
    orderId: order.razorpayOrderId,
    amount: onlineAmountOf(order),
    orderNumber: order.orderNumber,
    holdEndsAt: holdEndsAt?.toISOString() ?? null,
  };
}

export type ConfirmPaymentResult =
  | MarkPaidResult
  | { ok: true; status: "PROCESSING" | "FAILED" }
  | { ok: false; reason: "WRONG_ORDER" | "PROVIDER_ERROR" };

/**
 * Works out what happened to a Razorpay payment and acts on it. Used by the
 * checkout success handler and the webhook. If Razorpay only authorized the
 * payment (auto-capture off on the account), we capture it here, but only
 * when the order is still waiting and the amount is exactly what it asks online.
 * A payment for an order that's no longer waiting is left uncaptured, and
 * Razorpay gives the money back by itself.
 */
export async function confirmRazorpayPayment(input: {
  razorpayOrderId: string;
  paymentId: string;
  razorpay: RazorpayConfig;
}): Promise<ConfirmPaymentResult> {
  let payment;
  try {
    payment = await fetchRazorpayPayment(input.razorpay, input.paymentId);
  } catch (error) {
    console.error("[orders] could not read payment", error);
    return { ok: false, reason: "PROVIDER_ERROR" };
  }
  if (payment.order_id !== input.razorpayOrderId)
    return { ok: false, reason: "WRONG_ORDER" };

  if (payment.status === "failed") {
    await markPaymentFailed({
      razorpayOrderId: input.razorpayOrderId,
      paymentId: payment.id,
      amountPaise: payment.amount,
      method: payment.method,
      reason: null,
    });
    return { ok: true, status: "FAILED" };
  }

  if (payment.status === "authorized") {
    const target = await paymentTarget(input.razorpayOrderId);
    if (
      !target ||
      target.order.status !== target.waitingStatus ||
      payment.amount !== target.expected
    ) {
      return { ok: true, status: "PROCESSING" };
    }
    try {
      payment = await captureRazorpayPayment(
        input.razorpay,
        payment.id,
        payment.amount,
      );
    } catch (error) {
      // Someone else (the webhook, or auto-capture) may have captured it.
      payment = await fetchRazorpayPayment(
        input.razorpay,
        input.paymentId,
      ).catch(() => payment!);
      if (payment.status !== "captured") {
        console.error("[orders] capture failed", error);
        return { ok: true, status: "PROCESSING" };
      }
    }
  }

  if (payment.status !== "captured") return { ok: true, status: "PROCESSING" };
  return markOrderPaid({
    razorpayOrderId: input.razorpayOrderId,
    paymentId: payment.id,
    amountPaise: payment.amount,
    method: payment.method,
    razorpay: input.razorpay,
  });
}

/**
 * Saves a checkout email on an account that has none, so it's filled in next
 * time. Not verified, so it doesn't sign anyone in; skipped if another
 * account already uses it.
 */
async function rememberCheckoutEmail(
  customerId: string,
  email: string,
): Promise<void> {
  const taken = await prisma.customer.findFirst({
    where: { email, NOT: { id: customerId } },
    select: { id: true },
  });
  if (taken) return;
  await prisma.customer
    .updateMany({ where: { id: customerId, email: null }, data: { email } })
    .catch(() => undefined);
}
