import { prisma } from "@onwei/database";
import { REAL_ORDER_WHERE } from "../commerce/orderBoard";
import { slugifyUtmValue } from "./attribution";
import { rangeWindow, type AnalyticsRange } from "./range";

// Sales from our own orders (owner, 2026-12-11), to sit next to PostHog's
// visits: which sources and products bring real money. Cancelled orders
// don't count; unpaid checkouts were never orders.

export interface SalesBySourceRow {
  /** The link's utm_source, else the site that sent them, else "Direct". */
  source: string;
  orders: number;
  /** Rupees. */
  revenue: number;
}

const placedIn = (range: AnalyticsRange) => {
  const { from, to } = rangeWindow(range);
  return { gte: from, lt: to };
};

function sourceKey(o: {
  utmSource: string | null;
  referrerHost: string | null;
}): string {
  return o.utmSource
    ? slugifyUtmValue(o.utmSource) || o.utmSource
    : (o.referrerHost ?? "Direct");
}

/**
 * Orders and revenue by where the shopper came from: the visit they bought
 * on ("last visit"), and for Insiders the link they first signed up from
 * ("first came from").
 */
export async function getSalesBySource(range: AnalyticsRange): Promise<{
  lastVisit: SalesBySourceRow[];
  firstSignup: SalesBySourceRow[];
  /** Orders placed before sources were recorded (2026-12-11). */
  unrecorded: number;
}> {
  const orders = await prisma.order.findMany({
    where: {
      AND: [
        REAL_ORDER_WHERE,
        { status: { not: "CANCELLED" }, placedAt: placedIn(range) },
      ],
    },
    select: {
      total: true,
      utmSource: true,
      referrerHost: true,
      landingPage: true,
      contactEmail: true,
      contactPhone: true,
    },
  });
  const tally = (rows: { key: string; total: number }[]) => {
    const map = new Map<string, SalesBySourceRow>();
    for (const row of rows) {
      const entry = map.get(row.key) ?? {
        source: row.key,
        orders: 0,
        revenue: 0,
      };
      entry.orders += 1;
      entry.revenue += row.total;
      map.set(row.key, entry);
    }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  };
  // Orders from before this report existed have no landing page saved.
  const recorded = orders.filter((o) => o.landingPage !== null);

  const emails = [
    ...new Set(orders.map((o) => o.contactEmail).filter(Boolean)),
  ] as string[];
  const phones = [
    ...new Set(orders.map((o) => o.contactPhone).filter(Boolean)),
  ] as string[];
  const signups =
    emails.length || phones.length
      ? await prisma.waitlistEntry.findMany({
          where: {
            OR: [
              ...(emails.length ? [{ email: { in: emails } }] : []),
              ...(phones.length ? [{ phone: { in: phones } }] : []),
            ],
          },
          select: {
            email: true,
            phone: true,
            utmSource: true,
            referrerHost: true,
          },
        })
      : [];
  const signupOf = (o: {
    contactEmail: string | null;
    contactPhone: string | null;
  }) =>
    signups.find(
      (s) =>
        (o.contactEmail && s.email === o.contactEmail) ||
        (o.contactPhone && s.phone === o.contactPhone),
    );

  return {
    lastVisit: tally(
      recorded.map((o) => ({ key: sourceKey(o), total: o.total.toNumber() })),
    ),
    firstSignup: tally(
      orders.flatMap((o) => {
        const signup = signupOf(o);
        return signup
          ? [{ key: sourceKey(signup), total: o.total.toNumber() }]
          : [];
      }),
    ),
    unrecorded: orders.length - recorded.length,
  };
}

export interface ProductSalesRow {
  slug: string;
  name: string;
  units: number;
  /** Rupees, before order-level discounts and shipping. */
  revenue: number;
}

/** Units and revenue per product from real orders (free gifts left out). */
export async function getProductSales(
  range: AnalyticsRange,
): Promise<ProductSalesRow[]> {
  const items = await prisma.orderItem.findMany({
    where: {
      isFree: false,
      order: {
        AND: [
          REAL_ORDER_WHERE,
          { status: { not: "CANCELLED" }, placedAt: placedIn(range) },
        ],
      },
    },
    select: {
      quantity: true,
      totalAmount: true,
      productName: true,
      productVariant: { select: { product: { select: { slug: true } } } },
    },
  });
  const map = new Map<string, ProductSalesRow>();
  for (const item of items) {
    const slug = item.productVariant.product.slug;
    const row = map.get(slug) ?? {
      slug,
      name: item.productName,
      units: 0,
      revenue: 0,
    };
    row.units += item.quantity;
    row.revenue += item.totalAmount.toNumber();
    map.set(slug, row);
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue);
}
