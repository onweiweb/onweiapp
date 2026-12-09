import { prisma } from "@onwei/database";
import { cleanVariantLabel } from "../commerce/variantLabel";
import { toMinorUnits } from "../catalog/helpers";

/**
 * Admin numbers for the pre-order page: what's been ordered per product
 * size and colour, what stock there is, how many mystery boxes and Insider
 * gifts are owed, and each tier's count. Counts only, no customer details.
 */

export interface PreorderDemandRow {
  variantId: string;
  productId: string;
  name: string;
  variantLabel: string;
  /** Units in paid pre-orders. */
  ordered: number;
  /** Free stock right now. */
  stock: number;
  isFree: boolean;
}

export interface PreorderOverview {
  orders: number;
  units: number;
  /** Paise paid for these pre-orders. */
  collected: number;
  byTier: { label: string; orders: number; units: number }[];
  items: PreorderDemandRow[];
  gifts: PreorderDemandRow[];
}

export async function getPreorderOverview(
  campaignId: string,
): Promise<PreorderOverview> {
  const orders = await prisma.order.findMany({
    where: {
      preorderCampaignId: campaignId,
      kind: "PREORDER",
      deletedAt: null,
      status: { notIn: ["PENDING", "CANCELLED"] },
    },
    orderBy: [{ paidAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      preorderTierLabel: true,
      total: true,
      items: {
        select: {
          productVariantId: true,
          productName: true,
          variantLabel: true,
          quantity: true,
          isFree: true,
          productVariant: {
            select: {
              productId: true,
              inventory: {
                select: { quantityOnHand: true, quantityReserved: true },
              },
            },
          },
        },
      },
    },
  });

  const overview: PreorderOverview = {
    orders: orders.length,
    units: 0,
    collected: 0,
    byTier: [],
    items: [],
    gifts: [],
  };
  const tiers = new Map<string, { orders: number; units: number }>();
  const rows = new Map<string, PreorderDemandRow>();

  for (const order of orders) {
    overview.collected += toMinorUnits(order.total);
    const units = order.items
      .filter((i) => !i.isFree)
      .reduce((sum, i) => sum + i.quantity, 0);
    overview.units += units;
    const tier = tiers.get(order.preorderTierLabel ?? "") ?? {
      orders: 0,
      units: 0,
    };
    tier.orders++;
    tier.units += units;
    tiers.set(order.preorderTierLabel ?? "", tier);

    for (const item of order.items) {
      const key = `${item.isFree ? "g" : "p"}:${item.productVariantId}`;
      const row = rows.get(key) ?? {
        variantId: item.productVariantId,
        productId: item.productVariant.productId,
        name: item.productName,
        variantLabel: cleanVariantLabel(item.variantLabel),
        ordered: 0,
        stock: item.productVariant.inventory.reduce(
          (sum, r) => sum + Math.max(0, r.quantityOnHand - r.quantityReserved),
          0,
        ),
        isFree: item.isFree,
      };
      row.ordered += item.quantity;
      rows.set(key, row);
    }
  }

  overview.byTier = [...tiers].map(([label, t]) => ({
    label: label || "No tier",
    ...t,
  }));
  const all = [...rows.values()].sort((a, b) =>
    `${a.name} ${a.variantLabel}`.localeCompare(`${b.name} ${b.variantLabel}`),
  );
  overview.items = all.filter((r) => !r.isFree);
  overview.gifts = all.filter((r) => r.isFree);
  return overview;
}
