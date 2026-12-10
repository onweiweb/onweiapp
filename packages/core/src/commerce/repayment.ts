import { writeAuditLog } from "../admin/auditLog";
import type { AuditActor } from "../admin/types";
import { Prisma, prisma } from "@onwei/database";
import { toMinorUnits } from "../catalog/helpers";
import {
  cancelRazorpayPaymentLink,
  createRazorpayPaymentLink,
  RazorpayError,
  type RazorpayConfig,
} from "../payments/razorpay";
import { orderEmailAddress } from "./orderContact";
import { alertStaff, flagOrder } from "./attention";

/** Marks the attention note while a pay-again link is out. */
const WAITING = "Waiting for the customer to pay";

// "Pay again" (owner, 2026-12-10): orders whose online payment was refunded
// by mistake (the double-report bug, fixed the same day) keep their order;
// staff send a Razorpay payment link for what's owed, and the payment is
// recorded on the same order when Razorpay reports it (webhook
// payment_link.paid). No schema change: the link id and amount live in the
// audit log and the order's attention note.

/** Paise still owed on an online order: total minus what was kept. */
export async function amountOwed(orderId: string): Promise<number> {
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { total: true },
  });
  const payments = await prisma.payment.findMany({
    where: {
      orderId,
      provider: "razorpay",
      status: { in: ["SUCCESS", "REFUNDED"] },
    },
    select: { amount: true, refundedAmount: true },
  });
  const kept = payments.reduce(
    (sum, p) => sum + toMinorUnits(p.amount) - toMinorUnits(p.refundedAmount),
    0,
  );
  return Math.max(0, toMinorUnits(order.total) - kept);
}

export class RepaymentError extends Error {}

/**
 * Sends the customer a Razorpay payment link (SMS and email from Razorpay)
 * for what's owed on an open order. Returns the link to copy as well.
 */
export async function requestRepayment(
  orderId: string,
  actor: AuditActor,
  razorpay: RazorpayConfig | null,
): Promise<{ url: string; amount: number }> {
  if (!razorpay) throw new RepaymentError("Online payments aren't set up.");
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    select: {
      orderNumber: true,
      status: true,
      paymentMethod: true,
      needsAttention: true,
      contactPhone: true,
      customer: { select: { phone: true } },
    },
  });
  if (order.paymentMethod !== "RAZORPAY")
    throw new RepaymentError("This is a cash on delivery order.");
  if (["CANCELLED", "REFUNDED", "PENDING"].includes(order.status))
    throw new RepaymentError(
      "Only open, confirmed orders can be paid again. Cancelled or unpaid ones can't.",
    );
  const owed = await amountOwed(orderId);
  if (owed < 100) throw new RepaymentError("Nothing is owed on this order.");
  // One open link at a time, so the customer can't pay twice.
  if (order.needsAttention?.includes(WAITING))
    throw new RepaymentError(
      "A payment link is already out for this order (it works for 7 days). Share that one, or wait for it to expire.",
    );
  const contact = await orderEmailAddress(orderId);
  const phone = order.contactPhone ?? order.customer.phone ?? undefined;
  let link;
  try {
    link = await createRazorpayPaymentLink(razorpay, {
      amountPaise: owed,
      referenceId: `${order.orderNumber}-P${Date.now().toString(36)}`,
      description: `Payment for your Onwei order #${order.orderNumber}. This completes your order.`,
      customer: {
        name: contact?.name ?? undefined,
        email: contact?.email ?? undefined,
        contact: phone,
      },
      notify: { sms: Boolean(phone), email: Boolean(contact?.email) },
      notes: {
        onweiOrderId: orderId,
        purpose: "repay",
        orderNumber: order.orderNumber,
      },
      // Seven days to pay.
      expireBy: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60,
    });
  } catch (error) {
    throw new RepaymentError(
      error instanceof RazorpayError
        ? `Razorpay didn't make the link: ${error.message}`
        : "Couldn't reach Razorpay. Try again.",
    );
  }
  await prisma.$transaction(async (tx) => {
    await flagOrder(
      tx,
      orderId,
      `${WAITING} ${(owed / 100).toLocaleString("en-IN")} rupees by payment link (sent ${new Date().toISOString().slice(0, 10)}). Hold shipping until it's paid.`,
    );
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "order.repaymentLink",
        entityType: "Order",
        entityId: orderId,
        afterState: { linkId: link.id, url: link.short_url, amount: owed },
      },
      tx,
    );
  });
  return { url: link.short_url, amount: owed };
}

/**
 * Razorpay says a "pay again" link was paid (webhook payment_link.paid).
 * Records the payment on the order and clears the attention note. Repeats
 * do nothing.
 */
export async function recordRepayment(input: {
  orderId: string;
  paymentId: string;
  razorpayOrderId: string | null;
  amountPaise: number;
  method: string | null;
}): Promise<{ ok: boolean }> {
  let alert: string | null = null;
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${input.orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      select: { id: true, status: true, total: true, needsAttention: true },
    });
    if (!order) return { ok: false };
    const existing = await tx.payment.findUnique({
      where: {
        provider_providerPaymentId: {
          provider: "razorpay",
          providerPaymentId: input.paymentId,
        },
      },
      select: { id: true },
    });
    if (existing) return { ok: true };
    // What was owed before this payment.
    const kept = (
      await tx.payment.findMany({
        where: {
          orderId: input.orderId,
          provider: "razorpay",
          status: { in: ["SUCCESS", "REFUNDED"] },
        },
        select: { amount: true, refundedAmount: true },
      })
    ).reduce(
      (sum, p) => sum + toMinorUnits(p.amount) - toMinorUnits(p.refundedAmount),
      0,
    );
    const owed = Math.max(0, toMinorUnits(order.total) - kept);
    await tx.payment.create({
      data: {
        orderId: input.orderId,
        provider: "razorpay",
        providerPaymentId: input.paymentId,
        providerOrderId: input.razorpayOrderId,
        amount: new Prisma.Decimal(input.amountPaise).div(100),
        status: "SUCCESS",
        method: input.method,
      },
    });
    const rupees = (paise: number) => (paise / 100).toLocaleString("en-IN");
    const closed = ["CANCELLED", "REFUNDED"].includes(order.status);
    if (closed || input.amountPaise > owed) {
      // Kept and flagged, never refunded by itself (audit 2026-12-10).
      alert = closed
        ? `Paid ${rupees(input.amountPaise)} rupees by payment link, but the order is cancelled. Refund it from this page, or call the customer.`
        : `Paid ${rupees(input.amountPaise)} rupees by payment link but only ${rupees(owed)} was owed. Refund the extra ${rupees(input.amountPaise - owed)} rupees from this page.`;
      if (!(await flagOrder(tx, input.orderId, alert))) alert = null;
    } else {
      // Paid what was owed: the "waiting" note goes, other notes stay.
      const rest = (order.needsAttention ?? "")
        .split("\n")
        .filter((line) => line.trim() && !line.includes(WAITING))
        .join("\n");
      await tx.order.update({
        where: { id: input.orderId },
        data: { needsAttention: rest || null, paidAt: new Date() },
      });
    }
    await tx.orderStatusHistory.create({
      data: {
        orderId: input.orderId,
        status: order.status,
        note: `Paid by payment link (${rupees(input.amountPaise)} rupees)`,
        changedBy: "system",
      },
    });
    return { ok: true };
  });
  if (alert) await alertStaff(input.orderId, alert);
  return result;
}

/**
 * Stops the order's open pay-again link (order cancelled meanwhile), so it
 * can't be paid. Best effort; a payment that still lands is flagged.
 */
export async function cancelOpenRepaymentLink(
  orderId: string,
  razorpay: RazorpayConfig | null,
): Promise<void> {
  if (!razorpay) return;
  const sent = await prisma.auditLog.findFirst({
    where: {
      entityType: "Order",
      entityId: orderId,
      action: "order.repaymentLink",
    },
    orderBy: { createdAt: "desc" },
    select: { afterState: true },
  });
  const linkId = (sent?.afterState as { linkId?: string } | null)?.linkId;
  if (!linkId) return;
  await cancelRazorpayPaymentLink(razorpay, linkId).catch(() => undefined);
}
