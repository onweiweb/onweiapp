import { prisma } from "@onwei/database";
import { getOrderDetailById } from "../../commerce/account";
import { firstNameOf } from "./purposes";
import { publicSiteUrl } from "./memberValues";
import { sendWhatsApp, type SendWhatsAppResult } from "./send";
import type { TemplatePurpose } from "./purposes";

// WhatsApp order updates (owner, 2026-12-10): sent with the matching email,
// to the phone on the order. Each kind is off until staff pick an approved
// template and switch it on (admin WhatsApp templates), so calling this is
// always safe. Never throws.

export type OrderWhatsAppPurpose = Extract<
  TemplatePurpose,
  | "ORDER_CONFIRMED"
  | "PREORDER_CONFIRMED"
  | "ORDER_SHIPPED"
  | "ORDER_OUT_FOR_DELIVERY"
  | "ORDER_DELIVERED"
  | "ORDER_CANCELLED"
  | "ORDER_REFUNDED"
>;

function rupees(paise: number): string {
  const whole = paise % 100 === 0;
  return `₹${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  })}`;
}

const SHIP_DATE = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

/** The values an order message can fill, from one order. */
export async function orderMessageValues(
  orderId: string,
  extra: { refundAmount?: number } = {},
): Promise<{
  phone: string | null;
  customerId: string | null;
  values: Record<string, string | undefined>;
} | null> {
  const [order, row] = await Promise.all([
    getOrderDetailById(orderId),
    prisma.order.findUnique({
      where: { id: orderId },
      select: { customerId: true },
    }),
  ]);
  if (!order) return null;
  const name = order.customerName ?? order.address?.fullName ?? null;
  const bought = order.items.filter((item) => !item.isFree);
  return {
    phone: order.contactPhone ?? order.address?.phone ?? null,
    customerId: row?.customerId ?? null,
    values: {
      firstName: firstNameOf(name),
      fullName: name ?? undefined,
      orderNumber: order.orderNumber,
      orderTotal: rupees(order.total),
      // Part payment or cash on delivery: what to keep ready for the courier.
      cashDue: rupees(order.payOnDelivery),
      orderItems:
        bought
          .map((item) => `${item.productName} x ${item.quantity}`)
          .join(", ") || undefined,
      orderLink: `${publicSiteUrl()}/account/orders/${order.orderNumber}`,
      // The bag keeps an unpaid order's items, so checkout picks them up.
      checkoutLink: `${publicSiteUrl()}/checkout`,
      shipDate: order.preorder?.expectedShipDate
        ? SHIP_DATE.format(order.preorder.expectedShipDate)
        : undefined,
      courierName: order.courierName ?? undefined,
      trackingNumber: order.trackingNumber ?? undefined,
      trackingLink: order.trackingUrl ?? undefined,
      refundAmount:
        extra.refundAmount !== undefined
          ? rupees(extra.refundAmount)
          : undefined,
    },
  };
}

/** Sends one order update on WhatsApp, if that kind is switched on. */
export async function sendOrderWhatsApp(
  orderId: string,
  purpose: OrderWhatsAppPurpose,
  extra: { refundAmount?: number } = {},
): Promise<SendWhatsAppResult | null> {
  try {
    const found = await orderMessageValues(orderId, extra);
    if (!found?.phone) return null;
    return await sendWhatsApp({
      purpose,
      phone: found.phone,
      values: found.values,
      customerId: found.customerId ?? undefined,
    });
  } catch (error) {
    console.error("[whatsapp] order message failed", purpose, orderId, error);
    return null;
  }
}

export type CheckoutReminderResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "NOT_FOUND"
        | "NOT_UNPAID"
        | "NO_PHONE"
        | "NO_CONSENT"
        | "ALREADY_SENT"
        | "TEMPLATE_OFF"
        | "OPTED_OUT"
        | "FAILED";
    };

/** One "Finish your order" per shopper a day, so nobody is chased. */
const REMINDER_GAP_MS = 24 * 60 * 60 * 1000;

/**
 * "Finish your order" on WhatsApp for an online checkout that wasn't paid
 * (owner, 2026-12-16), sent by staff. Only to shoppers who agreed to WhatsApp
 * offers (Insiders, or the checkout tick box): Meta counts it as marketing.
 * Recorded in the audit log.
 */
export async function sendCheckoutReminder(
  orderId: string,
  staffUserId: string,
  now: Date = new Date(),
): Promise<CheckoutReminderResult> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentMethod: true,
      codAdvance: true,
      paidAt: true,
      deletedAt: true,
      customerId: true,
    },
  });
  if (!order || order.deletedAt) return { ok: false, reason: "NOT_FOUND" };
  // An online checkout, or a part payment whose advance wasn't paid.
  const unpaid =
    (order.paymentMethod === "RAZORPAY" || order.codAdvance.gt(0)) &&
    !order.paidAt &&
    (order.status === "CANCELLED" || order.status === "PENDING");
  if (!unpaid) return { ok: false, reason: "NOT_UNPAID" };
  // One a day per shopper, not per order: a shopper often leaves several
  // checkouts (each retry replaces the last).
  const reminded = await prisma.auditLog.findMany({
    where: {
      action: "order.checkout_reminder",
      entityType: "Order",
      createdAt: { gte: new Date(now.getTime() - REMINDER_GAP_MS) },
    },
    select: { entityId: true },
  });
  const recent =
    reminded.length > 0 &&
    (await prisma.order.count({
      where: {
        id: { in: reminded.map((r) => r.entityId) },
        customerId: order.customerId,
      },
    })) > 0;
  if (recent) return { ok: false, reason: "ALREADY_SENT" };
  const found = await orderMessageValues(order.id);
  if (!found?.phone) return { ok: false, reason: "NO_PHONE" };
  const { loadContacts, marketingAllowed } = await import("./contacts");
  const [contact] = await loadContacts([found.phone]);
  if (!contact || !marketingAllowed(contact))
    return { ok: false, reason: "NO_CONSENT" };
  const result = await sendWhatsApp({
    purpose: "CHECKOUT_REMINDER",
    phone: found.phone,
    values: found.values,
    customerId: found.customerId ?? undefined,
  });
  if (result.status === "skipped")
    return {
      ok: false,
      reason:
        result.reason === "OPTED_OUT"
          ? "OPTED_OUT"
          : result.reason === "MISSING_VALUE"
            ? "FAILED"
            : "TEMPLATE_OFF",
    };
  if (result.status === "failed") return { ok: false, reason: "FAILED" };
  await prisma.auditLog.create({
    data: {
      actorType: "STAFF",
      staffUserId,
      action: "order.checkout_reminder",
      entityType: "Order",
      entityId: order.id,
      afterState: { orderNumber: order.orderNumber, channel: "whatsapp" },
    },
  });
  return { ok: true };
}
