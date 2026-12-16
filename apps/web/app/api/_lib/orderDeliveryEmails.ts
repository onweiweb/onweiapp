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

/**
 * "On its way" and "delivered" emails for orders iThink's webhook just
 * moved. Call it from a background task (`after`); a failed email never undoes
 * the update. Admin's buttons use the same core lookup
 * (apps/admin/app/api/_lib/orderDeliveryEmails.ts).
 */
export async function sendOrderDeliveryEmails(
  events: OrderEvent[],
): Promise<void> {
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
}
