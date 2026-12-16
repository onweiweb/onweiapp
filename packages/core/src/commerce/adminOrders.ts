import { Prisma, prisma, type OrderStatus } from "@onwei/database";
import { writeAuditLog } from "../admin/auditLog";
import type { AuditActor } from "../admin/types";
import { toMinorUnits } from "../catalog/helpers";
import { updateOrderStatus } from "../orders/updateOrderStatus";
import type { RazorpayConfig } from "../payments/razorpay";
import type { IthinkDeps } from "../logistics/cardShipments";
import { cancelOrderShipment } from "../logistics/orderShipments";
import { refundPayment } from "./orders";
import { sendOrderCancelledEmail } from "./cancelEmail";
import { sendMetaOrderEvent } from "../analytics/metaPurchase";
import { flagOrder, flagOrderAndAlert } from "./attention";
import { cancelOpenRepaymentLink } from "./repayment";
import { sendOrderWhatsApp } from "../messaging/whatsapp/orderMessages";

/** Staff actions on an order. Every one writes history and an audit row. */

export class OrderActionError extends Error {}

/** Packed (if not yet) and shipped, with the courier and tracking number. */
export async function shipOrder(
  orderId: string,
  input: { courierName: string; trackingNumber: string },
  actor: AuditActor,
): Promise<void> {
  const courierName = input.courierName.trim();
  const trackingNumber = input.trackingNumber.trim();
  if (courierName.length < 2)
    throw new OrderActionError("Add the courier's name.");
  if (trackingNumber.length < 4)
    throw new OrderActionError("Add the tracking number from the courier.");
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { status: true },
  });
  if (order.status === "CONFIRMED") {
    await updateOrderStatus(
      { orderId, toStatus: "PACKED", note: "Packed" },
      actor,
    );
  } else if (order.status !== "PACKED") {
    throw new OrderActionError(
      "Only confirmed or packed orders can be shipped.",
    );
  }
  await updateOrderStatus(
    { orderId, toStatus: "SHIPPED", note: `${courierName} ${trackingNumber}` },
    actor,
  );
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: orderId },
      data: { courierName, trackingNumber },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "order.tracking",
        entityType: "Order",
        entityId: orderId,
        afterState: { courierName, trackingNumber },
      },
      tx,
    );
  });
}

/** Cash on delivery: the courier handed the cash over. */
export async function markCodCollected(
  orderId: string,
  actor: AuditActor,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: {
        paymentMethod: true,
        codCollectedAt: true,
        total: true,
        codAdvance: true,
        status: true,
      },
    });
    // Part payment: the courier only collected what was left after the
    // advance paid online.
    const collected = order.total.minus(order.codAdvance);
    if (order.paymentMethod !== "COD")
      throw new OrderActionError("This order was paid online.");
    if (order.codCollectedAt)
      throw new OrderActionError("Already marked as collected.");
    if (
      ![
        "SHIPPED",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "RETURN_REQUESTED",
        "RETURNED",
      ].includes(order.status)
    ) {
      throw new OrderActionError("Mark it shipped first.");
    }
    await tx.order.update({
      where: { id: orderId },
      data: { codCollectedAt: new Date() },
    });
    await tx.payment.create({
      data: {
        orderId,
        provider: "cod",
        providerPaymentId: `cod-${orderId}`,
        amount: collected,
        status: "SUCCESS",
        method: "cod",
      },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "order.codCollected",
        entityType: "Order",
        entityId: orderId,
        afterState: { amount: collected.toString() },
      },
      tx,
    );
  });
}

/**
 * Staff cancel a confirmed order before it ships: stock goes back, coupon
 * uses are released, and an online payment is refunded in full.
 */
export async function cancelOrderByStaff(
  orderId: string,
  reason: string,
  actor: AuditActor,
  razorpay: RazorpayConfig | null,
  ithink: IthinkDeps = {},
): Promise<{ refunded: boolean; refundProblem?: string }> {
  const clean = reason.trim();
  if (clean.length < 3)
    throw new OrderActionError("Add a short reason for the customer.");
  const result = await cancelOrder(
    orderId,
    clean,
    { staffUserId: actor.staffUserId },
    razorpay,
    ithink,
  );
  await sendOrderCancelledEmail(orderId, {
    byCustomer: false,
    refunded: result.refunded,
    refundAmount: result.refundAmount,
  });
  // Meta learns the sale fell through (ads can leave these buyers out).
  await sendMetaOrderEvent(orderId, "OrderCancelled");
  return { refunded: result.refunded, refundProblem: result.refundProblem };
}

/** Orders a customer can still cancel themselves: anything not shipped. */
export const CUSTOMER_CANCELLABLE: readonly OrderStatus[] = [
  "CONFIRMED",
  "PACKED",
];

/**
 * A customer cancels their own order (owner, 2026-12-10: any time before it
 * ships). Same steps as a staff cancel: the courier booking first, stock
 * back, coupon uses released, a full refund of what was paid online. Throws
 * OrderActionError with a plain message when it can't be cancelled.
 */
export async function cancelOrderByCustomer(
  customerId: string,
  orderNumber: string,
  reason: string,
  razorpay: RazorpayConfig | null,
  ithink: IthinkDeps = {},
): Promise<{
  orderId: string;
  refunded: boolean;
  refundId: string | null;
  refundAmount: number;
  refundProblem?: string;
}> {
  const order = await prisma.order.findFirst({
    where: { customerId, orderNumber, deletedAt: null },
    select: { id: true },
  });
  if (!order) throw new OrderActionError("We couldn't find that order.");
  const clean = reason.replace(/\s+/g, " ").trim().slice(0, 300);
  const result = await cancelOrder(
    order.id,
    clean ? `Cancelled by the customer: ${clean}` : "Cancelled by the customer",
    { staffUserId: null, customerId },
    razorpay,
    ithink,
  );
  // Tell them: the refund email (and its WhatsApp), and the Cancelled
  // WhatsApp. Staff cancels do this from admin.
  // refundPayment already sent the Refund WhatsApp (its email is folded into
  // the cancellation email below).
  await sendOrderCancelledEmail(order.id, {
    byCustomer: true,
    refunded: result.refunded,
    refundAmount: result.refundAmount,
  });
  await sendMetaOrderEvent(order.id, "OrderCancelled");
  await sendOrderWhatsApp(order.id, "ORDER_CANCELLED");
  return {
    orderId: order.id,
    refunded: result.refunded,
    refundId: result.refundId,
    refundAmount: result.refundAmount,
    refundProblem: result.refundProblem,
  };
}

/** The one cancel, for staff and customers. */
async function cancelOrder(
  orderId: string,
  note: string,
  by: { staffUserId: string | null; customerId?: string },
  razorpay: RazorpayConfig | null,
  ithink: IthinkDeps,
): Promise<{
  refunded: boolean;
  refundProblem?: string;
  refundId: string | null;
  refundAmount: number;
}> {
  const clean = note;
  const changedBy = by.staffUserId ?? `customer:${by.customerId ?? ""}`;
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { status: true, paymentMethod: true, total: true, paidAt: true },
  });
  if (!CUSTOMER_CANCELLABLE.includes(order.status)) {
    throw new OrderActionError(
      by.staffUserId
        ? "Only orders that haven't shipped can be cancelled here."
        : order.status === "CANCELLED"
          ? "This order is already cancelled."
          : "This order has already shipped, so it can't be cancelled. You can return it once it arrives.",
    );
  }
  // The courier booking goes first: if iThink can't cancel it (the parcel
  // may be picked up), the order stays as it is.
  const courier = await cancelOrderShipment(
    orderId,
    { staffUserId: by.staffUserId },
    ithink,
  );
  if (!courier.ok)
    throw new OrderActionError(
      by.staffUserId
        ? courier.message
        : "It looks like your order is already with the courier, so it can't be cancelled. Contact us and we'll help.",
    );
  // Paid online: the order carries a "refund owed" note from the moment
  // it's cancelled until the refund is saved, so a crash in between can't
  // leave a paid, cancelled order unnoticed (audit 2026-12-10).
  // paidAt is set by an online payment only: a paid online order, or a part
  // payment order's advance (refunded in full on cancel, owner 2026-12-16).
  const owesRefund = Boolean(order.paidAt);
  const refundNote =
    "Cancelled and the customer paid online: the refund hasn't been confirmed yet. If this note stays, refund it from this page.";
  await prisma.$transaction(async (tx) => {
    // Cancel only from a status that can still be cancelled, as it is now
    // (it may have moved while the courier booking was being cancelled).
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: { in: [...CUSTOMER_CANCELLABLE] } },
      data: { status: "CANCELLED", cancelReason: clean },
    });
    if (claimed.count === 0)
      throw new OrderActionError("This order just changed. Refresh the page.");
    if (owesRefund) await flagOrder(tx, orderId, refundNote);
    const items = await tx.orderItem.findMany({
      where: { orderId },
      include: { productVariant: { select: { sku: true } } },
    });
    for (const item of items) {
      const row =
        (item.warehouseId
          ? await tx.inventory.findUnique({
              where: {
                productVariantId_warehouseId: {
                  productVariantId: item.productVariantId,
                  warehouseId: item.warehouseId,
                },
              },
            })
          : null) ??
        (await tx.inventory.findFirst({
          where: { productVariantId: item.productVariantId },
        }));
      if (!row) continue;
      await tx.inventory.update({
        where: { id: row.id },
        data: { quantityOnHand: { increment: item.quantity } },
      });
      await tx.inventoryLog.create({
        data: {
          productVariantId: item.productVariantId,
          variantSku: item.productVariant.sku,
          changeQty: item.quantity,
          reason: "ADJUSTMENT",
          actorType: by.staffUserId ? "STAFF" : "SYSTEM",
          actorId: by.staffUserId ?? by.customerId ?? null,
        },
      });
    }
    await tx.couponRedemption.updateMany({
      where: { orderId, status: { in: ["RESERVED", "CONFIRMED"] } },
      data: { status: "RELEASED" },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId,
        status: "CANCELLED",
        note: clean,
        changedBy,
      },
    });
    await writeAuditLog(
      {
        staffUserId: by.staffUserId,
        action: by.staffUserId ? "order.cancel" : "order.cancel.customer",
        entityType: "Order",
        entityId: orderId,
        beforeState: { status: order.status },
        afterState: {
          status: "CANCELLED",
          reason: clean,
          ...(by.customerId && !by.staffUserId
            ? { cancelledBy: "customer", customerId: by.customerId }
            : {}),
        },
      },
      tx,
    );
  });

  // A pay-again link still out for this order can't be paid any more.
  await cancelOpenRepaymentLink(orderId, razorpay);
  const none = { refunded: false, refundId: null, refundAmount: 0 };
  if (!owesRefund) return none;
  const left = await refundableAmount(orderId);
  if (left <= 0) {
    await clearNote(orderId, refundNote);
    return none;
  }
  const refund = await refundPayment({
    orderId,
    amountPaise: left,
    note: `Cancelled: ${clean}`,
    razorpay,
    staffUserId: by.staffUserId,
  });
  if (!refund.ok) {
    await flagOrderAndAlert(
      orderId,
      `Cancelled, but the refund of ${(left / 100).toLocaleString("en-IN")} rupees didn't go through (${refund.message ?? refund.reason}). Refund it from this page.`,
    );
    return {
      ...none,
      refundProblem: refund.message ?? refund.reason,
    };
  }
  await clearNote(orderId, refundNote);
  return { refunded: true, refundId: refund.refundId, refundAmount: left };
}

/** Takes one note out of the order's attention box, leaving any others. */
async function clearNote(orderId: string, note: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { needsAttention: true },
  });
  if (!order?.needsAttention?.includes(note)) return;
  const rest = order.needsAttention
    .split("\n")
    .filter((line) => line.trim() && line.trim() !== note)
    .join("\n");
  await prisma.order.update({
    where: { id: orderId },
    data: { needsAttention: rest || null },
  });
}

/** What's still refundable on an order's online payments, paise. */
export async function refundableAmount(orderId: string): Promise<number> {
  const payments = await prisma.payment.findMany({
    where: {
      orderId,
      provider: "razorpay",
      status: { in: ["SUCCESS", "REFUNDED"] },
    },
  });
  return payments.reduce(
    (sum, p) => sum + toMinorUnits(p.amount) - toMinorUnits(p.refundedAmount),
    0,
  );
}

/** A goodwill or partial refund staff choose to give, paise. */
export async function refundOrderAmount(
  orderId: string,
  amountPaise: number,
  note: string,
  actor: AuditActor,
  razorpay: RazorpayConfig | null,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!Number.isInteger(amountPaise) || amountPaise < 100)
    return { ok: false, message: "Enter at least ₹1." };
  const left = await refundableAmount(orderId);
  if (amountPaise > left) {
    return {
      ok: false,
      message: `Only ₹${(left / 100).toLocaleString("en-IN")} is left to refund on this order.`,
    };
  }
  const result = await refundPayment({
    orderId,
    amountPaise,
    note: note.trim() || "Refund by staff",
    razorpay,
    staffUserId: actor.staffUserId,
  });
  if (!result.ok) {
    return {
      ok: false,
      message:
        result.reason === "PAYMENT_UNAVAILABLE"
          ? "Online refunds aren't set up here. Check the Razorpay keys."
          : `Razorpay didn't accept the refund${result.message ? `: ${result.message}` : ""}.`,
    };
  }
  await writeAuditLog({
    staffUserId: actor.staffUserId,
    action: "order.refund",
    entityType: "Order",
    entityId: orderId,
    afterState: {
      amount: new Prisma.Decimal(amountPaise).dividedBy(100).toString(),
      note,
    },
  });
  return { ok: true };
}

export async function clearNeedsAttention(
  orderId: string,
  actor: AuditActor,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const before = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: { needsAttention: true },
    });
    await tx.order.update({
      where: { id: orderId },
      data: { needsAttention: null },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "order.attentionCleared",
        entityType: "Order",
        entityId: orderId,
        beforeState: before,
      },
      tx,
    );
  });
}

/** Product: can it be returned, and its tax details (HSN code, GST %). */
export async function updateProductCommerce(
  productId: string,
  input: {
    isReturnable: boolean;
    hsnCode: string | null;
    gstRate: number | null;
    /** Missing keeps it as it is. */
    giftOnly?: boolean;
  },
  actor: AuditActor,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const hsn = input.hsnCode?.replace(/\s/g, "") || null;
  if (hsn && !/^\d{4,8}$/.test(hsn))
    return { ok: false, error: "HSN codes are 4 to 8 digits." };
  if (input.gstRate !== null && !(input.gstRate >= 0 && input.gstRate <= 40)) {
    return {
      ok: false,
      error: "Enter a GST rate from 0 to 40, or leave it empty.",
    };
  }
  await prisma.$transaction(async (tx) => {
    const before = await tx.product.findUniqueOrThrow({
      where: { id: productId },
      select: {
        isReturnable: true,
        hsnCode: true,
        gstRate: true,
        giftOnly: true,
      },
    });
    const after = await tx.product.update({
      where: { id: productId },
      data: {
        ...(input.giftOnly === undefined ? {} : { giftOnly: input.giftOnly }),
        isReturnable: input.isReturnable,
        hsnCode: hsn,
        gstRate:
          input.gstRate === null ? null : new Prisma.Decimal(input.gstRate),
      },
      select: {
        isReturnable: true,
        hsnCode: true,
        gstRate: true,
        giftOnly: true,
      },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "product.commerce",
        entityType: "Product",
        entityId: productId,
        beforeState: before,
        afterState: after,
      },
      tx,
    );
  });
  return { ok: true };
}

export async function setCategoryReturnable(
  categoryId: string,
  isReturnable: boolean,
  actor: AuditActor,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const before = await tx.category.findUniqueOrThrow({
      where: { id: categoryId },
      select: { isReturnable: true },
    });
    await tx.category.update({
      where: { id: categoryId },
      data: { isReturnable },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "category.returnable",
        entityType: "Category",
        entityId: categoryId,
        beforeState: before,
        afterState: { isReturnable },
      },
      tx,
    );
  });
}
