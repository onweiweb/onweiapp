import { prisma, type Prisma } from "@onwei/database";
import { renderOrderAttentionAlertEmail, sendEmailSafely } from "@onwei/emails";

// Orders that need a person (owner, 2026-12-10): a payment that came late or
// twice, a refund that failed, a pay-again link to check. Payments never
// refund themselves, so these must be seen: the note is added (never
// overwrites an earlier one), the dashboard and Orders list count them, and
// staff get an email.

type Client = Pick<Prisma.TransactionClient, "order">;

/**
 * Adds a note to the order's "needs attention" box. Use inside the same
 * transaction as the change it describes; call alertStaff after it commits.
 */
export async function flagOrder(
  client: Client,
  orderId: string,
  note: string,
): Promise<boolean> {
  const order = await client.order.findUnique({
    where: { id: orderId },
    select: { needsAttention: true },
  });
  if (!order) return false;
  const current = order.needsAttention?.trim() ?? "";
  if (current.includes(note)) return false;
  await client.order.update({
    where: { id: orderId },
    data: { needsAttention: current ? `${current}\n${note}` : note },
  });
  return true;
}

/** Emails staff (ORDER_ALERT_EMAIL) about a flagged order. Never throws. */
export async function alertStaff(orderId: string, note: string): Promise<void> {
  try {
    const to = process.env.ORDER_ALERT_EMAIL;
    if (!to) return;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { orderNumber: true },
    });
    if (!order) return;
    const base = process.env.ADMIN_APP_URL ?? "https://admin.onwei.in";
    await sendEmailSafely(
      to,
      renderOrderAttentionAlertEmail({
        orderNumber: order.orderNumber,
        note,
        adminUrl: `${base}/orders/${orderId}`,
      }),
    );
  } catch (error) {
    console.error("[orders] staff alert failed", orderId, error);
  }
}

/** Flag and email in one go, outside a transaction. */
export async function flagOrderAndAlert(
  orderId: string,
  note: string,
): Promise<void> {
  if (await flagOrder(prisma, orderId, note)) await alertStaff(orderId, note);
}
