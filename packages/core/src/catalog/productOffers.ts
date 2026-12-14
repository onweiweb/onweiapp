import { prisma } from "@onwei/database";
import { formatOrdinalDate } from "../dates/ordinalDates";
import { leadImageInclude, leadImageUrl } from "../commerce/leadImage";
import { variantLabelOf } from "../commerce/variantLabel";
import {
  couponInclude,
  countCouponUses,
  describeGive,
  loadFreeItemInfo,
  toPricingCoupon,
} from "../commerce/couponEligibility";
import { liveTier } from "../preorders/campaign";
import { getStorefront } from "../preorders/storefront";

/**
 * The "Offers & gifts" row on a product page (owner, 2026-12-14, Nykaa-style
 * reference): the live lap's gift, the Insider gift, and coupons staff ticked
 * "Show on product pages". Same rules as the bag: dates, on/off, uses left,
 * which products and which kind of order a code covers. Nothing personal:
 * codes for named people and credits never show, and a gift with no stock
 * hides instead of promising a box we can't send. Everyone sees the same row
 * (the page is prebuilt); Insiders-only items show with a lock.
 *
 * Plain strings only: the result is cached with unstable_cache.
 */
export interface ProductOffer {
  id: string;
  kind: "GIFT" | "CODE" | "AUTO";
  /** Gift: the product's name, as in the order summary. Code: the code. */
  title: string;
  /** One short line under the title, with the main conditions. */
  detail: string;
  /** Small tag: "Free", or the saving ("10% off"). */
  tag: string;
  imageUrl: string | null;
  /** The code to copy, for typed codes. */
  code: string | null;
  /** Set when only some shoppers get it ("Insiders only"). */
  locked: string | null;
}

const DATE = { month: "short" } as const;

function rupees(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

async function giftsInStock(
  variantIds: string[],
): Promise<Map<string, { label: string; imageUrl: string | null }>> {
  const out = new Map<string, { label: string; imageUrl: string | null }>();
  if (variantIds.length === 0) return out;
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: [...new Set(variantIds)] } },
    include: { ...leadImageInclude, inventory: true },
  });
  for (const variant of variants) {
    const stock = variant.inventory.reduce(
      (sum, row) =>
        sum + Math.max(0, row.quantityOnHand - row.quantityReserved),
      0,
    );
    if (stock <= 0) continue;
    const label = variantLabelOf(variant.attributes);
    out.set(variant.id, {
      label: label
        ? `${variant.product.name} (${label})`
        : variant.product.name,
      imageUrl: leadImageUrl(variant),
    });
  }
  return out;
}

export async function listProductOffers(
  product: { id: string; categoryId: string },
  now: Date = new Date(),
): Promise<ProductOffer[]> {
  const storefront = await getStorefront(now);
  const campaign = storefront.campaign;
  const tier =
    storefront.state === "PREORDER_OPEN" &&
    campaign &&
    campaign.productIds.includes(product.id)
      ? liveTier(campaign, now)
      : null;
  const orderKind = tier ? "PREORDERS" : "ORDERS";

  const coupons = await prisma.coupon.findMany({
    where: {
      showOnProductPage: true,
      isActive: true,
      kind: "STANDARD",
      audience: { in: ["EVERYONE", "INSIDERS", "FIRST_ORDER"] },
      appliesTo: { in: [orderKind, "BOTH"] },
      OR: [{ startsAt: null }, { startsAt: { lte: now } }],
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
    },
    include: couponInclude,
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    take: 20,
  });

  const gifts = await giftsInStock(
    [tier?.giftVariantId, tier ? campaign?.insiderGiftVariantId : null].filter(
      (id): id is string => Boolean(id),
    ),
  );
  const offers: ProductOffer[] = [];

  if (tier?.giftVariantId) {
    const gift = gifts.get(tier.giftVariantId);
    if (gift)
      offers.push({
        id: `lap-${tier.id}`,
        kind: "GIFT",
        title: gift.label,
        detail: [
          tier.giftLabel?.trim() || "Free with your pre-order",
          `till ${formatOrdinalDate(new Date(tier.endsAt.getTime() - 1), DATE)}`,
        ].join(" · "),
        tag: "Free",
        imageUrl: gift.imageUrl,
        code: null,
        locked: tier.insidersOnly ? "Insiders only" : null,
      });
  }
  const insiderGiftId = tier ? campaign?.insiderGiftVariantId : null;
  if (insiderGiftId) {
    const gift = gifts.get(insiderGiftId);
    if (gift)
      offers.push({
        id: `insider-${insiderGiftId}`,
        kind: "GIFT",
        title: gift.label,
        detail: "Insider gift with your pre-order",
        tag: "Free",
        imageUrl: gift.imageUrl,
        code: null,
        locked: "Insiders only",
      });
  }

  const freeItems = await loadFreeItemInfo(coupons);
  for (const coupon of coupons) {
    if (
      coupon.scope === "CATEGORIES" &&
      !coupon.categoryIds.includes(product.categoryId)
    )
      continue;
    if (coupon.scope === "PRODUCTS" && !coupon.productIds.includes(product.id))
      continue;
    if (
      coupon.usageLimit !== null &&
      (await countCouponUses(coupon.id)) >= coupon.usageLimit
    )
      continue;
    const pricing = toPricingCoupon(coupon, "auto", freeItems);
    if (!pricing) continue;
    const give = pricing.give;
    if (give.type === "FREE_ITEM" && !give.available) continue;

    const code = coupon.code.toUpperCase();
    const auto = coupon.autoApply;
    const freeItem = give.type === "FREE_ITEM" ? give : null;
    // Only what a shopper needs to know at a glance (owner, 2026-12-14:
    // compact cards, no details box).
    const conditions: string[] = [];
    if (pricing.minOrderValue)
      conditions.push(`on ${rupees(pricing.minOrderValue)}+`);
    if (pricing.minItems && pricing.minItems > 1)
      conditions.push(`buy ${pricing.minItems}+`);
    if (coupon.audience === "FIRST_ORDER") conditions.push("first order");
    if (pricing.prepaidOnly) conditions.push("online payment");
    if (coupon.endsAt)
      conditions.push(
        `till ${formatOrdinalDate(new Date(coupon.endsAt.getTime() - 1), DATE)}`,
      );
    if (auto) conditions.push("applied in your bag");
    const base =
      coupon.description?.trim() ||
      (freeItem
        ? auto
          ? "Free with your order"
          : `Free with code ${code}`
        : describeGive(give));

    offers.push({
      id: `coupon-${coupon.id}`,
      kind: auto ? "AUTO" : "CODE",
      title: freeItem ? freeItem.itemLabel : auto ? "Automatic offer" : code,
      detail: [base, ...conditions].join(" · "),
      tag: freeItem ? "Free" : describeGive(give),
      imageUrl: freeItem
        ? ((await giftsInStock([freeItem.variantId])).get(freeItem.variantId)
            ?.imageUrl ?? null)
        : null,
      code: auto ? null : code,
      locked: coupon.audience === "INSIDERS" ? "Insiders only" : null,
    });
  }
  return offers;
}
