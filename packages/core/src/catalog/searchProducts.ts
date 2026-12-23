import { withShopPrices } from "./productPage";
import { prisma } from "@onwei/database";
import { mapToListItem } from "./mapProduct";
import { storefrontProductWhere } from "../preorders/storefront";
import type { ProductListItem } from "./types";
import { closeMatchScore } from "./closeMatch";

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

const productInclude = {
  images: { orderBy: [{ sortOrder: "asc" as const }, { id: "asc" as const }] },
  variants: {
    where: { status: "ACTIVE" as const },
    include: { inventory: true },
  },
  reviews: { where: { isApproved: true }, select: { rating: true } },
};

export interface SearchResult {
  products: ProductListItem[];
  /** True when nothing matched every word and these are the closest matches. */
  closest: boolean;
}

/**
 * Header search (client feedback 2026-12-09, products only). Every word has
 * to appear in the name, title line, description, highlight tags or
 * category. Plain database matching: the catalog is small, so no search
 * service is needed yet (see ProductSearchIndex). Name matches come first.
 * When nothing matches, the closest products by name, title line, category
 * and tags (spaces and hyphens ignored, small typos forgiven, see
 * closeMatch.ts; client feedback 2026-12-22).
 */
export async function searchProducts(
  query: string,
  limit = 24,
): Promise<SearchResult> {
  const terms = searchTerms(query);
  const where = await storefrontProductWhere();
  if (terms.length > 0) {
    const products = await prisma.product.findMany({
      where: {
        AND: [
          where,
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
      include: productInclude,
    });
    if (products.length > 0) {
      const nameHits = (name: string) =>
        terms.filter((term) => name.toLowerCase().includes(term)).length;
      return {
        closest: false,
        products: await withShopPrices(
          products
            .map((product) => ({ product, hits: nameHits(product.name) }))
            .sort((a, b) => b.hits - a.hits)
            .slice(0, limit)
            .map(({ product }) => mapToListItem(product)),
        ),
      };
    }
  }

  // Nothing had every word: score the whole (small) catalog in memory.
  const all = await prisma.product.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 300,
    include: { ...productInclude, category: { select: { name: true } } },
  });
  const close = all
    .map((product) => ({
      product,
      score: closeMatchScore(query, {
        name: product.name,
        other: [
          product.subtitle ?? "",
          product.category?.name ?? "",
          ...product.highlightTags,
        ],
      }),
    }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  return {
    closest: close.length > 0,
    products: await withShopPrices(
      close.map(({ product }) => mapToListItem(product)),
    ),
  };
}
