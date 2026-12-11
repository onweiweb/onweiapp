import { prisma } from "@onwei/database";
import { variantLabelOf } from "../commerce/variantLabel";
import { leadImageInclude, leadImageUrl } from "../commerce/leadImage";
import type { FreeItem } from "../pricing/engine";
import type { PreorderCampaignView, PreorderTierView } from "./campaign";

/**
 * The free items on a pre-order: the lap's gift (one per order, owner
 * 2026-12-10, however many items are in the bag), the
 * Insider gift (one per order) and free items from coupons. The price, the
 * reserve and the balance are worked out by the bag (`getCartView`), with
 * the same engine as every other order.
 */

export interface PreorderGift {
  variantId: string;
  quantity: number;
  /** Shown to the customer, e.g. "Lap 1 mystery box". */
  reason: string;
  /** Product name and size. */
  itemLabel: string;
  /** The gift product's photo, shown beside it in the bag and checkout. */
  imageUrl: string | null;
}

async function giftLabels(variantIds: string[]): Promise<Map<string, string>> {
  if (variantIds.length === 0) return new Map();
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: variantIds } },
    include: { product: { select: { name: true } } },
  });
  return new Map(
    variants.map((variant) => {
      const label = variantLabelOf(variant.attributes);
      return [
        variant.id,
        label ? `${variant.product.name} (${label})` : variant.product.name,
      ];
    }),
  );
}

export async function preorderGiftsFor(input: {
  campaign: Pick<PreorderCampaignView, "insiderGiftVariantId">;
  tier: Pick<PreorderTierView, "label" | "giftVariantId" | "giftLabel">;
  /** Paid items in the bag. */
  itemCount: number;
  /** The Insider discount is on for this bag. */
  insider: boolean;
  freeItems: readonly FreeItem[];
}): Promise<PreorderGift[]> {
  const ids = [
    input.tier.giftVariantId,
    input.insider ? input.campaign.insiderGiftVariantId : null,
  ].filter((id): id is string => Boolean(id));
  const labels = await giftLabels(ids);
  const gifts: Omit<PreorderGift, "imageUrl">[] = [];
  const box = input.tier.giftVariantId;
  if (box && labels.has(box) && input.itemCount > 0)
    gifts.push({
      variantId: box,
      quantity: 1,
      reason: input.tier.giftLabel?.trim() || `${input.tier.label} mystery box`,
      itemLabel: labels.get(box)!,
    });
  const insiderGift = input.campaign.insiderGiftVariantId;
  if (input.insider && insiderGift && labels.has(insiderGift))
    gifts.push({
      variantId: insiderGift,
      quantity: 1,
      reason: "Insider gift",
      itemLabel: labels.get(insiderGift)!,
    });
  for (const free of input.freeItems) {
    gifts.push({
      variantId: free.variantId,
      quantity: free.quantity,
      reason: `Free with ${free.code}`,
      itemLabel: free.itemLabel,
    });
  }
  const photos = await giftPhotos(gifts.map((gift) => gift.variantId));
  return gifts.map((gift) => ({
    ...gift,
    imageUrl: photos.get(gift.variantId) ?? null,
  }));
}

async function giftPhotos(
  variantIds: string[],
): Promise<Map<string, string | null>> {
  if (variantIds.length === 0) return new Map();
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: [...new Set(variantIds)] } },
    include: leadImageInclude,
  });
  return new Map(variants.map((v) => [v.id, leadImageUrl(v)]));
}
