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
      orderItems:
        bought
          .map((item) => `${item.productName} x ${item.quantity}`)
          .join(", ") || undefined,
      orderLink: `${publicSiteUrl()}/account/orders/${order.orderNumber}`,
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
