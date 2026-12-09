import { withShopPrices } from "./productPage";
import { prisma } from "@onwei/database";
import { mapToListItem } from "./mapProduct";
import { storefrontProductWhere } from "../preorders/storefront";
import type { ProductListItem } from "./types";

/** Search words, lowercased: at most 6, each 2 to 40 characters. */
export function searchTerms(query: string): string[] {
  return [
    ...new Set(
      query
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word.length >= 2 && word.length <= 40),
    ),
  ].slice(0, 6);
}

/**
 * Header search (client feedback 2026-12-09, products only). Every word has
 * to appear in the name, title line, description, highlight tags or
 * category. Plain database matching: the catalog is small, so no search
 * service is needed yet (see ProductSearchIndex). Name matches come first.
 */
export async function searchProducts(
  query: string,
  limit = 24,
): Promise<ProductListItem[]> {
  const terms = searchTerms(query);
  if (terms.length === 0) return [];
  const products = await prisma.product.findMany({
    where: {
      AND: [
        await storefrontProductWhere(),
        ...terms.map((term) => ({
          OR: [
            { name: { contains: term, mode: "insensitive" as const } },
            { subtitle: { contains: term, mode: "insensitive" as const } },
            { description: { contains: term, mode: "insensitive" as const } },
            { highlightTags: { has: term } },
            {
              category: {
                name: { contains: term, mode: "insensitive" as const },
              },
            },
          ],
        })),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 60,
    include: {
      images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      variants: { where: { status: "ACTIVE" }, include: { inventory: true } },
      reviews: { where: { isApproved: true }, select: { rating: true } },
    },
  });
  const nameHits = (name: string) =>
    terms.filter((term) => name.toLowerCase().includes(term)).length;
  return withShopPrices(
    products
      .map((product) => ({ product, hits: nameHits(product.name) }))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, limit)
      .map(({ product }) => mapToListItem(product)),
  );
}
