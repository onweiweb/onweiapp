import {
  autoIssueAndEmailInvoice,
  getOrderDetailById,
  sendMetaPurchase,
  notifyPreorderConfirmed,
  sendOrderToIthink,
  sendOrderWhatsApp,
} from "@onwei/core";
import {
  renderNewOrderAlertEmail,
  renderOrderConfirmationEmail,
  createEmailSender,
  sendEmailSafely,
  type OrderEmailInput,
} from "@onwei/emails";
import { after } from "next/server";

/**
 * Sends the order confirmation (and the staff alert when ORDER_ALERT_EMAIL is
 * set) after the response has gone out. Called only when an order is newly
 * confirmed, so each order gets one confirmation. A pre-order gets the
 * pre-order confirmation (tier price, gifts, expected ship date) instead.
 */
export function sendOrderEmailsInBackground(orderId: string): void {
  const task = async () => {
    try {
      const order = await getOrderDetailById(orderId);
      if (!order) return;
      const input: OrderEmailInput = {
        name: order.customerName,
        orderNumber: order.orderNumber,
        paymentMethod: order.paymentMethod,
        items: order.items.map((i) => ({
          name: i.productName,
          variant: i.variantLabel,
          quantity: i.quantity,
          total: i.unitPrice * i.quantity,
          free: i.isFree,
        })),
        subtotal: order.subtotal,
        discounts: order.discounts,
        shippingFee: order.shippingFee,
        codFee: order.codFee,
        total: order.total,
        codAdvance: order.codAdvance,
        address: order.address,
        siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
      };
      if (order.preorder) {
        await notifyPreorderConfirmed(orderId, {
          siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
        });
      } else if (order.contactEmail) {
        await sendEmailSafely(
          order.contactEmail,
          renderOrderConfirmationEmail(input),
        );
      }
      await sendOrderWhatsApp(
        orderId,
        order.preorder ? "PREORDER_CONFIRMED" : "ORDER_CONFIRMED",
      );
      const alertTo = process.env.ORDER_ALERT_EMAIL;
      if (alertTo) {
        const adminUrl = `${process.env.ADMIN_APP_URL ?? "https://admin.onwei.in"}/orders/${orderId}`;
        await sendEmailSafely(
          alertTo,
          renderNewOrderAlertEmail({
            ...input,
            adminUrl,
            contact: { email: order.contactEmail, phone: order.contactPhone },
            isPreorder: Boolean(order.preorder),
          }),
          // Same verified address, shown as "Onwei Orders" (not Insiders).
          createEmailSender({
            ...process.env,
            EMAIL_FROM: asOrdersSender(process.env.EMAIL_FROM),
          }),
        );
      }
    } catch (error) {
      console.error("[email] order email failed", error);
    }
  };
  try {
    after(task);
  } catch {
    void task();
  }
}

/**
 * A newly confirmed order: the confirmation email (and staff alert), and the
 * order goes to iThink so it shows up in the portal for a label. A send that
 * fails stays on the order in admin with a "Send to iThink" button.
 * Pre-orders are not sent: they ship when the stock is ready, so staff send
 * them to iThink from the order page.
 */
export function afterOrderConfirmed(orderId: string): void {
  sendOrderEmailsInBackground(orderId);
  // Meta learns about the sale from our server too (skipped when the shopper
  // declined ad cookies).
  after(() => sendMetaPurchase(orderId));
  // The invoice, when the shop issues invoices on payment.
  after(() => autoIssueAndEmailInvoice(orderId, "PAID"));
  const task = async () => {
    try {
      const order = await getOrderDetailById(orderId);
      if (!order || order.preorder) return;
      const result = await sendOrderToIthink(orderId, null);
      if (!result.ok && result.reason !== "NOT_SET_UP") {
        console.warn("[ithink] order not sent", orderId, result.reason);
      } else if (result.ok && result.outcome !== "BOOKED") {
        console.warn("[ithink] order not booked", orderId, result.outcome);
      }
    } catch (error) {
      console.error("[ithink] order send failed", orderId, error);
    }
  };
  try {
    after(task);
  } catch {
    void task();
  }
}

/** "Onwei Insiders <insiders@x>" becomes "Onwei Orders <insiders@x>". */
function asOrdersSender(from: string | undefined): string | undefined {
  if (!from) return from;
  const address = /<([^>]+)>/.exec(from)?.[1] ?? from.trim();
  return `Onwei Orders <${address}>`;
}
