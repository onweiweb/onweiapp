import { withShopPrices } from "./productPage";
import { prisma } from "@onwei/database";
import { SHOP_ORDER } from "./shopOrder";
import { mapToListItem } from "./mapProduct";
import { storefrontProductWhere } from "../preorders/storefront";
import { sortProductList } from "./helpers";
import type { ProductSort } from "./helpers";
import type { CategorySummary, ProductListItem } from "./types";

/**
 * Products visible on the storefront for a category, excluding DRAFT and
 * ARCHIVED products (not just DRAFT, the defensible reading of
 * "discontinued") and soft-deleted ones. Returns null if the category
 * doesn't exist or isn't active.
 */
export async function listActiveProductsByCategorySlug(
  categorySlug: string,
  sort: ProductSort = "featured",
): Promise<{ category: CategorySummary; products: ProductListItem[] } | null> {
  const category = await prisma.category.findFirst({
    where: { slug: categorySlug, isActive: true },
  });
  if (!category) return null;

  const products = await prisma.product.findMany({
    where: { ...(await storefrontProductWhere()), categoryId: category.id },
    orderBy: SHOP_ORDER,
    include: {
      images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      variants: { where: { status: "ACTIVE" }, include: { inventory: true } },
      reviews: { where: { isApproved: true }, select: { rating: true } },
    },
  });

  return {
    category: {
      id: category.id,
      name: category.name,
      slug: category.slug,
      imageUrl: category.imageUrl,
      metaTitle: category.metaTitle,
      metaDescription: category.metaDescription,
    },
    products: sortProductList(
      await withShopPrices(products.map(mapToListItem)),
      sort,
    ),
  };
}
