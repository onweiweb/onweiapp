import { prisma } from "@onwei/database";
import { renderOrderCancelledEmail, sendEmailSafely } from "@onwei/emails";
import { orderEmailAddress } from "./orderContact";

/**
 * Emails the customer that their order is cancelled (owner, 2026-12-10), with
 * whether money is coming back. Sent for staff and customer cancels. Never
 * throws: a failed email must not undo a cancel.
 */
export async function sendOrderCancelledEmail(
  orderId: string,
  input: { byCustomer: boolean; refunded: boolean; refundAmount: number },
): Promise<void> {
  try {
    const [to, order] = await Promise.all([
      orderEmailAddress(orderId),
      prisma.order.findUnique({
        where: { id: orderId },
        select: { orderNumber: true, paymentMethod: true, paidAt: true },
      }),
    ]);
    if (!to?.email || !order) return;
    await sendEmailSafely(
      to.email,
      renderOrderCancelledEmail({
        name: to.name,
        orderNumber: order.orderNumber,
        byCustomer: input.byCustomer,
        refundAmount: input.refundAmount,
        refunded: input.refunded,
        // paidAt is set by online payments only (a part payment's advance too).
        paidOnline: Boolean(order.paidAt),
        siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? process.env.WEB_APP_URL,
      }),
    );
  } catch (error) {
    console.error("[email] cancel email failed", orderId, error);
  }
}
