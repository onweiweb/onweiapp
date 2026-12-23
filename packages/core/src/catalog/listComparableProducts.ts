import { withShopPricesForComparison } from "./productPage";
import { prisma } from "@onwei/database";
import { mapSpecs } from "./mapProduct";
import { mapCompareRows } from "./productPageText";
import { storefrontProductWhere } from "../preorders/storefront";
import { toMinorUnits } from "./helpers";
import type { ComparisonProduct } from "./types";

/**
 * Sibling products (same category, excludes self, ACTIVE only) for the PDP
 * comparison table, a lighter query than `listRelatedProducts` since the
 * table only needs specs/price/lead image, not review summaries or stock.
 */
/**
 * "Find your wei" (client mat sheet, 2026-12-09): when a product has rows
 * written for the comparison table, the table shows every live product in
 * its category that also has them, the same order on every page (cheapest
 * first), so the page can highlight the current one. Empty otherwise.
 */
export async function listCompareSet(
  productId: string,
  limit = 3,
): Promise<ComparisonProduct[]> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { categoryId: true, compareRows: true },
  });
  if (!product || mapCompareRows(product.compareRows).length === 0) return [];
  const rows = await prisma.product.findMany({
    where: {
      AND: [await storefrontProductWhere(), { categoryId: product.categoryId }],
    },
    include: {
      images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], take: 1 },
      variants: {
        where: { status: "ACTIVE" },
        orderBy: { price: "asc" },
        take: 1,
      },
    },
  });
  const set = rows
    .map((row) => ({ row, compareRows: mapCompareRows(row.compareRows) }))
    .filter(({ row, compareRows }) => compareRows.length > 0 && row.variants[0])
    .map(({ row, compareRows }) => ({
      slug: row.slug,
      name: row.name,
      priceMinorUnits: toMinorUnits(row.variants[0]!.price),
      imageUrl: row.images[0]?.url ?? null,
      specs: mapSpecs(row.specs),
      compareRows,
    }))
    .sort(
      (a, b) =>
        a.priceMinorUnits - b.priceMinorUnits || a.name.localeCompare(b.name),
    )
    .slice(0, limit);
  return withShopPricesForComparison(set);
}

/**
 * Siblings for the product page's table, at today's prices (pre-order and
 * offers off, the MRP kept) like every product card (owner, 2026-12-23: the
 * table showed MRPs).
 */
export async function listComparableProducts(
  productId: string,
  limit = 2,
): Promise<ComparisonProduct[]> {
  return withShopPricesForComparison(
    await comparableSiblings(productId, limit),
  );
}

/** At list prices: the callers price the whole table once. */
async function comparableSiblings(
  productId: string,
  limit: number,
): Promise<ComparisonProduct[]> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { categoryId: true, specs: true },
  });
  if (!product) return [];

  const currentLabels = new Set(
    mapSpecs(product.specs).map((spec) => spec.label),
  );
  if (currentLabels.size === 0) return [];

  // Category is a coarse grouping (Pickleball holds paddles *and* apparel),
  // so a same-category sibling isn't necessarily comparable, a polo's
  // single "Fabric" spec doesn't line up against a paddle's core/sweet-spot
  // table just because both happen to have *some* specs. Over-fetch and
  // keep only siblings whose spec labels actually overlap with this
  // product's, rather than trusting category (or a bare specs.length > 0
  // check) alone.
  const candidates = await prisma.product.findMany({
    where: {
      AND: [
        await storefrontProductWhere(),
        { categoryId: product.categoryId, id: { not: productId } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: limit * 5,
    include: {
      images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], take: 1 },
      variants: {
        where: { status: "ACTIVE" },
        orderBy: { price: "asc" },
        take: 1,
      },
    },
  });

  const comparable: ComparisonProduct[] = [];
  for (const sibling of candidates) {
    const specs = mapSpecs(sibling.specs);
    const variant = sibling.variants[0];
    const sharedLabels = specs.filter((spec) =>
      currentLabels.has(spec.label),
    ).length;
    // At least half of this product's spec rows need to line up, or the
    // comparison table ends up mostly "-" for one column.
    if (!variant || sharedLabels < currentLabels.size / 2) continue;
    comparable.push({
      slug: sibling.slug,
      name: sibling.name,
      priceMinorUnits: toMinorUnits(variant.price),
      imageUrl: sibling.images[0]?.url ?? null,
      specs,
    });
    if (comparable.length >= limit) break;
  }
  return comparable;
}

/**
 * Category page "Pick what fits you" table (client feedback 2026-11-16):
 * the first product in the category that has comparable siblings, plus up
 * to two of them. Empty when nothing in the category lines up (the table
 * then hides itself).
 */
export async function listCategoryComparison(
  categorySlug: string,
  limit = 3,
): Promise<ComparisonProduct[]> {
  const anchors = await prisma.product.findMany({
    where: {
      ...(await storefrontProductWhere()),
      category: { slug: categorySlug },
    },
    orderBy: { createdAt: "asc" },
    take: 5,
    include: {
      images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], take: 1 },
      variants: {
        where: { status: "ACTIVE" },
        orderBy: { price: "asc" },
        take: 1,
      },
    },
  });
  for (const anchor of anchors) {
    const specs = mapSpecs(anchor.specs);
    const variant = anchor.variants[0];
    if (specs.length === 0 || !variant) continue;
    const siblings = await comparableSiblings(anchor.id, limit - 1);
    if (siblings.length === 0) continue;
    // Priced once for the whole table, as the cards are.
    return withShopPricesForComparison([
      {
        slug: anchor.slug,
        name: anchor.name,
        priceMinorUnits: toMinorUnits(variant.price),
        imageUrl: anchor.images[0]?.url ?? null,
        specs,
      },
      ...siblings,
    ]);
  }
  return [];
}
