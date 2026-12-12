import { priceCart } from "../pricing/engine";
import {
  getInsiderDefaultPercent,
  getInsiderStackMode,
} from "../insiders/insiderTiers";
import { getStorefront } from "../preorders/storefront";
import { lapPricingFor, liveTier } from "../preorders/campaign";
import { listShopOffers } from "../commerce/couponEligibility";
import { prisma } from "@onwei/database";
import type { ProductListItem } from "./types";
import { getSiteSetting } from "../settings/siteSetting";

export * from "./productPageText";

/**
 * The product page price block (client feedback 2026-12-09). The text
 * helpers live in productPageText.ts (browser-safe).
 */

export interface DisplayPrice {
  /** Paise: the struck-through price (MRP). Null when nothing is off. */
  mrp: number | null;
  /** Paise: what everyone pays today. */
  selling: number;
  /** Whole percent off the MRP, or 0. */
  percentOff: number;
  /** Paise: what an Insider pays today (equal to selling when no extra). */
  insider: number;
  insiderPercent: number;
  /**
   * Why Insiders pay less, for the line under the price: "Insider week, 20%
   * off" while the Insider week lap runs (the lap is their whole discount),
   * otherwise "extra 5% off for Onwei Insiders". Null when it's the same.
   */
  insiderNote: string | null;
}

export interface PricedItem {
  /** Any unique key, e.g. the variant id. */
  key: string;
  productId: string;
  categoryId: string;
  priceMinorUnits: number;
  compareAtPriceMinorUnits: number | null;
}

/**
 * Loads what shop prices depend on once (storefront state, Insider percent,
 * automatic offers) and returns a function that prices one item with the
 * same engine as the bag. Owner, 2026-12-10: a product has one price (MRP);
 * every discount is set on Coupons and discounts, so shop prices come from
 * here and never from a second price field.
 */
export async function loadShopPricing(): Promise<
  (item: PricedItem) => DisplayPrice
> {
  const [storefront, insiderPercent, insiderMode, offers] = await Promise.all([
    getStorefront(),
    getInsiderDefaultPercent(),
    getInsiderStackMode(),
    listShopOffers(),
  ]);
  const campaign = storefront.campaign;
  return (item) => {
    const tier =
      storefront.state === "PREORDER_OPEN" &&
      campaign &&
      campaign.productIds.includes(item.productId)
        ? liveTier(campaign)
        : null;
    const goods = (insider: boolean) => {
      const lap = lapPricingFor(tier, insider);
      return priceCart({
        lines: [
          {
            key: item.key,
            productId: item.productId,
            categoryId: item.categoryId,
            unitPrice: item.priceMinorUnits,
            compareAtPrice: item.compareAtPriceMinorUnits,
            quantity: 1,
          },
        ],
        insider:
          insider && lap.insiderExtra && insiderPercent > 0
            ? { percent: insiderPercent }
            : null,
        insiderMode,
        orderKind: tier ? "PREORDER" : "STANDARD",
        preorder:
          tier && lap.lapApplies
            ? { percent: tier.percent, label: tier.label }
            : null,
        coupons: insider ? offers.insiders : offers.everyone,
        paymentMethod: "RAZORPAY",
        shipping: { freeThreshold: 0, fee: 0 },
        codFee: 0,
      }).merchandiseTotal;
    };
    const selling = goods(false);
    const insider = Math.min(selling, goods(true));
    const base = Math.max(
      item.priceMinorUnits,
      item.compareAtPriceMinorUnits ?? 0,
    );
    const mrp = base > selling ? base : null;
    const insiderNote =
      insider >= selling
        ? null
        : tier?.insidersOnly
          ? `${tier.label}, ${Math.round(((base - insider) / base) * 100)}% off`
          : insiderPercent > 0
            ? `extra ${insiderPercent}% off for Onwei Insiders`
            : null;
    return {
      mrp,
      selling,
      percentOff: mrp ? Math.round(((mrp - selling) / mrp) * 100) : 0,
      insider,
      insiderPercent,
      insiderNote,
    };
  };
}

/** The product page price block for each variant. */
export async function getProductDisplayPrices(product: {
  id: string;
  categoryId: string;
  variants: {
    id: string;
    priceMinorUnits: number;
    compareAtPriceMinorUnits: number | null;
  }[];
}): Promise<Record<string, DisplayPrice>> {
  const priceOf = await loadShopPricing();
  return Object.fromEntries(
    product.variants.map((variant) => [
      variant.id,
      priceOf({
        key: variant.id,
        productId: product.id,
        categoryId: product.categoryId,
        priceMinorUnits: variant.priceMinorUnits,
        compareAtPriceMinorUnits: variant.compareAtPriceMinorUnits,
      }),
    ]),
  );
}

/**
 * Product cards, search and related products: the lowest price becomes what
 * a shopper pays today, with the MRP kept for a struck-through line.
 */
export async function withShopPrices<T extends ProductListItem>(
  items: T[],
): Promise<T[]> {
  if (items.length === 0) return items;
  const [priceOf, rows, setting] = await Promise.all([
    loadShopPricing(),
    prisma.product.findMany({
      where: { id: { in: items.map((i) => i.id) } },
      select: { id: true, categoryId: true },
    }),
    getSiteSetting(),
  ]);
  const categoryOf = new Map(rows.map((r) => [r.id, r.categoryId]));
  return items.map((raw) => {
    // The pill on picked products, with the words set in admin.
    const item = {
      ...raw,
      badge: raw.onweiLoves ? setting.pickBadgeLabel : null,
    };
    const categoryId = categoryOf.get(item.id);
    if (!categoryId) return item;
    const price = (minor: number) =>
      priceOf({
        key: item.id,
        productId: item.id,
        categoryId,
        priceMinorUnits: minor,
        compareAtPriceMinorUnits: null,
      });
    const low = price(item.priceRangeMinorUnits.min);
    const high = price(item.priceRangeMinorUnits.max);
    return {
      ...item,
      priceRangeMinorUnits: { min: low.selling, max: high.selling },
      mrpMinorUnits: low.mrp ?? item.mrpMinorUnits ?? null,
    };
  });
}

/** The comparison table's price row: what a shopper pays today. */
export async function withShopPricesForComparison<
  T extends { slug: string; priceMinorUnits: number },
>(items: T[]): Promise<T[]> {
  if (items.length === 0) return items;
  const [priceOf, rows] = await Promise.all([
    loadShopPricing(),
    prisma.product.findMany({
      where: { slug: { in: items.map((i) => i.slug) } },
      select: { id: true, slug: true, categoryId: true },
    }),
  ]);
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  return items.map((item) => {
    const row = bySlug.get(item.slug);
    if (!row) return item;
    const price = priceOf({
      key: row.id,
      productId: row.id,
      categoryId: row.categoryId,
      priceMinorUnits: item.priceMinorUnits,
      compareAtPriceMinorUnits: null,
    });
    return {
      ...item,
      priceMinorUnits: price.selling,
      mrpMinorUnits: price.mrp,
    };
  });
}
