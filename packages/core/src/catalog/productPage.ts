import { priceCart } from "../pricing/engine";
import {
  getInsiderDefaultPercent,
  getInsiderStackMode,
} from "../insiders/insiderTiers";
import { getStorefront } from "../preorders/storefront";
import { liveTier } from "../preorders/campaign";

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
}

/**
 * The price block for each variant, worked out with the same engine as the
 * bag: MRP (compare-at price, else the normal price), today's selling price
 * (with the live pre-order lap on campaign products) and the Insider price.
 */
export async function getProductDisplayPrices(product: {
  id: string;
  categoryId: string;
  variants: {
    id: string;
    priceMinorUnits: number;
    compareAtPriceMinorUnits: number | null;
  }[];
}): Promise<Record<string, DisplayPrice>> {
  const [storefront, insiderPercent, insiderMode] = await Promise.all([
    getStorefront(),
    getInsiderDefaultPercent(),
    getInsiderStackMode(),
  ]);
  const campaign = storefront.campaign;
  const tier =
    storefront.state === "PREORDER_OPEN" &&
    campaign &&
    campaign.productIds.includes(product.id)
      ? liveTier(campaign)
      : null;

  const out: Record<string, DisplayPrice> = {};
  for (const variant of product.variants) {
    const goods = (insider: boolean) => {
      const result = priceCart({
        lines: [
          {
            key: variant.id,
            productId: product.id,
            categoryId: product.categoryId,
            unitPrice: variant.priceMinorUnits,
            compareAtPrice: variant.compareAtPriceMinorUnits,
            quantity: 1,
          },
        ],
        insider:
          insider && insiderPercent > 0 ? { percent: insiderPercent } : null,
        insiderMode,
        orderKind: tier ? "PREORDER" : "STANDARD",
        preorder: tier ? { percent: tier.percent, label: tier.label } : null,
        coupons: [],
        paymentMethod: "RAZORPAY",
        shipping: { freeThreshold: 0, fee: 0 },
        codFee: 0,
      });
      return result.merchandiseTotal;
    };
    const selling = goods(false);
    const insider = goods(true);
    const base = Math.max(
      variant.priceMinorUnits,
      variant.compareAtPriceMinorUnits ?? 0,
    );
    const mrp = base > selling ? base : null;
    out[variant.id] = {
      mrp,
      selling,
      percentOff: mrp ? Math.round(((mrp - selling) / mrp) * 100) : 0,
      insider,
      insiderPercent,
    };
  }
  return out;
}
