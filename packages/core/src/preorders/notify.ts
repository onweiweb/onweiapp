import { shopperShipDate } from "../dates/ordinalDates";
import { prisma } from "@onwei/database";
import { cleanVariantLabel } from "../commerce/variantLabel";
import {
  renderPreorderConfirmedEmail,
  sendEmailSafely,
  type PreorderEmailInput,
} from "@onwei/emails";
import { toMinorUnits } from "../catalog/helpers";
import { formatIstDate } from "../dates/istFormat";
import { getPreorderCampaign } from "./campaign";

/**
 * Emails the customer their pre-order confirmation once it's paid in full:
 * the tier price, the gifts, and when it should ship. Never throws: a failed
 * email must not undo a payment.
 */
export async function notifyPreorderConfirmed(
  orderId: string,
  options: { siteUrl?: string } = {},
): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, customer: { select: { name: true } } },
    });
    if (!order || order.kind !== "PREORDER" || !order.contactEmail) return;
    const campaign = order.preorderCampaignId
      ? await getPreorderCampaign(order.preorderCampaignId)
      : null;
    const input: PreorderEmailInput = {
      name: order.customer.name,
      orderNumber: order.orderNumber,
      items: order.items
        .filter((i) => !i.isFree)
        .map((item) => ({
          label: `${item.productName}${cleanVariantLabel(item.variantLabel) ? ` (${cleanVariantLabel(item.variantLabel)})` : ""}`,
          quantity: item.quantity,
          total: toMinorUnits(item.totalAmount),
        })),
      tierLabel: order.preorderTierLabel,
      gifts: order.items
        .filter((i) => i.isFree)
        .map(
          (i) =>
            `${i.freeReason ?? "Free"}: ${cleanVariantLabel(i.variantLabel) || i.productName}`,
        ),
      total: toMinorUnits(order.total),
      payOnDelivery:
        order.paymentMethod === "COD"
          ? toMinorUnits(order.total) - toMinorUnits(order.codAdvance)
          : 0,
      expectedShipDate: campaign?.expectedShipDate
        ? formatIstDate(shopperShipDate(campaign.expectedShipDate)!)
        : null,
      siteUrl: options.siteUrl,
    };
    await sendEmailSafely(
      order.contactEmail,
      renderPreorderConfirmedEmail(input),
    );
  } catch (error) {
    console.error("[preorders] confirmation email failed", error);
  }
}
