import { prisma } from "@onwei/database";
import {
  renderPreorderBalanceEmail,
  renderPreorderCreditEmail,
  renderPreorderReservedEmail,
  rupeesText,
  sendEmailSafely,
  type PreorderEmailInput,
} from "@onwei/emails";
import { toMinorUnits } from "../catalog/helpers";
import { firstNameOf } from "../messaging/whatsapp/purposes";
import { sendWhatsApp } from "../messaging/whatsapp/send";
import { getPreorderCampaign } from "./campaign";

/** The deadline is exclusive (midnight): the last day to pay is the day before. */
function lastDayBefore(moment: Date): Date {
  return new Date(moment.getTime() - 1);
}

/**
 * Tells the customer about their pre-order by email and WhatsApp (when the
 * WhatsApp template for it is set up and switched on in admin). Never
 * throws: a failed message must not undo a payment or a cancellation.
 */

export type PreorderEvent =
  | { type: "RESERVED" }
  | { type: "BALANCE"; reminder: number }
  | { type: "CREDIT" };

const DATE = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export async function notifyPreorder(
  orderId: string,
  event: PreorderEvent,
  options: { siteUrl?: string } = {},
): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        customer: { select: { id: true, name: true } },
      },
    });
    if (!order || order.kind !== "PREORDER") return;
    const campaign = order.preorderCampaignId
      ? await getPreorderCampaign(order.preorderCampaignId)
      : null;
    const paid = order.items.filter((i) => !i.isFree);
    const name = order.customer.name;
    const items = paid.map((item) => ({
      label: `${item.productName}${item.variantLabel ? ` (${item.variantLabel})` : ""}`,
      quantity: item.quantity,
      total: toMinorUnits(item.totalAmount),
    }));
    const product =
      items.length === 0
        ? "Your pre-order"
        : items.map((item) => `${item.label} x ${item.quantity}`).join(", ");
    const input: PreorderEmailInput = {
      name,
      orderNumber: order.orderNumber,
      items,
      tierLabel: order.preorderTierLabel,
      gifts: order.items
        .filter((i) => i.isFree)
        .map(
          (i) =>
            `${i.freeReason ?? "Free"}: ${i.variantLabel || i.productName}`,
        ),
      total: toMinorUnits(order.total),
      paidNow: toMinorUnits(order.reserveTotal ?? 0),
      balance: toMinorUnits(order.balanceDue ?? 0),
      expectedShipDate: campaign?.expectedShipDate
        ? DATE.format(campaign.expectedShipDate)
        : null,
      balanceDueBy: campaign
        ? DATE.format(lastDayBefore(campaign.deadlines.balanceDueAt))
        : null,
      siteUrl: options.siteUrl,
    };

    // Everything a pre-order WhatsApp can fill (see whatsapp/values.ts).
    const orderValues = {
      firstName: firstNameOf(name),
      fullName: name ?? undefined,
      orderNumber: order.orderNumber,
      orderPath: order.orderNumber,
      product,
      paidNow: rupeesText(input.paidNow),
      balance: rupeesText(input.balance),
      balanceDueBy: input.balanceDueBy ?? undefined,
      shipDate: input.expectedShipDate ?? undefined,
    };

    if (event.type === "RESERVED") {
      if (order.contactEmail)
        await sendEmailSafely(
          order.contactEmail,
          renderPreorderReservedEmail(input),
        );
      if (order.contactPhone)
        await sendWhatsApp({
          purpose: "PREORDER_RESERVED",
          phone: order.contactPhone,
          customerId: order.customer.id,
          values: orderValues,
        });
      return;
    }

    if (event.type === "BALANCE") {
      if (order.contactEmail)
        await sendEmailSafely(
          order.contactEmail,
          renderPreorderBalanceEmail({ ...input, reminder: event.reminder }),
        );
      if (order.contactPhone)
        await sendWhatsApp({
          purpose: "PREORDER_BALANCE",
          phone: order.contactPhone,
          customerId: order.customer.id,
          values: orderValues,
        });
      return;
    }

    if (!order.creditCouponId) return;
    const credit = await prisma.coupon.findUnique({
      where: { id: order.creditCouponId },
      select: { code: true, endsAt: true },
    });
    if (!credit) return;
    const validUntil = credit.endsAt
      ? DATE.format(credit.endsAt)
      : "no end date";
    const amount = toMinorUnits(order.reserveTotal ?? 0);
    if (order.contactEmail)
      await sendEmailSafely(
        order.contactEmail,
        renderPreorderCreditEmail({
          name,
          orderNumber: order.orderNumber,
          amount,
          creditCode: credit.code.toUpperCase(),
          validUntil,
          siteUrl: options.siteUrl,
        }),
      );
    if (order.contactPhone)
      await sendWhatsApp({
        purpose: "PREORDER_CREDIT",
        phone: order.contactPhone,
        customerId: order.customer.id,
        values: {
          firstName: firstNameOf(name),
          fullName: name ?? undefined,
          orderNumber: order.orderNumber,
          amount: rupeesText(amount),
          creditCode: credit.code.toUpperCase(),
          validUntil,
        },
      });
  } catch (error) {
    console.error("[preorders] notify failed", error);
  }
}
