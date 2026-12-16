import {
  deliveredInvoiceAttachment,
  getOrderDeliveryEmail,
  markInvoiceEmailed,
  sendMetaOrderEvent,
  sendOrderWhatsApp,
  type OrderEvent,
} from "@onwei/core";
import {
  renderOrderDeliveredEmail,
  renderOrderShippedEmail,
  sendEmailSafely,
} from "@onwei/emails";
import { after } from "next/server";

/**
 * "On its way" and "delivered" emails for orders a courier update just
 * moved. Sent after the response; a failed email never undoes the update.
 * The storefront has the same wrapper for iThink's webhook; the order
 * details come from core's getOrderDeliveryEmail.
 */
export function sendOrderDeliveryEmails(events: OrderEvent[]): void {
  if (events.length === 0) return;
  const task = async () => {
    for (const event of events) {
      try {
        // WhatsApp update too (off until its template is switched on).
        await sendOrderWhatsApp(
          event.orderId,
          event.type === "SHIPPED"
            ? "ORDER_SHIPPED"
            : event.type === "OUT_FOR_DELIVERY"
              ? "ORDER_OUT_FOR_DELIVERY"
              : "ORDER_DELIVERED",
        );
        // Meta hears about deliveries (a real sale for COD orders).
        if (event.type === "DELIVERED")
          await sendMetaOrderEvent(event.orderId, "OrderDelivered");
        if (event.type === "OUT_FOR_DELIVERY") continue;
        // Delivered: the invoice (when invoices are on) rides along as a PDF.
        const invoice =
          event.type === "DELIVERED"
            ? await deliveredInvoiceAttachment(event.orderId)
            : null;
        const email = await getOrderDeliveryEmail(event.orderId);
        if (!email) continue;
        const sent = await sendEmailSafely(
          email.to,
          event.type === "SHIPPED"
            ? renderOrderShippedEmail(email.input)
            : {
                ...renderOrderDeliveredEmail(email.input),
                ...(invoice ? { attachments: [invoice.attachment] } : {}),
              },
        );
        if (sent && invoice) await markInvoiceEmailed(invoice.invoiceId);
      } catch (error) {
        console.error("[email] delivery email failed", event.orderId, error);
      }
    }
  };
  try {
    after(task);
  } catch {
    void task();
  }
}
