import { withShopPrices } from "./productPage";
import { prisma } from "@onwei/database";
import { SHOP_ORDER } from "./shopOrder";
import { mapToListItem } from "./mapProduct";
import { storefrontProductWhere } from "../preorders/storefront";
import type { ProductListItem } from "./types";

/**
 * Backs the Homepage product grid. There's no `isFeatured`/homepage-ordering
 * field in the schema, so this is a placeholder curation strategy (newest
 * active products first), not real merchandising control. Adding a real
 * featured flag would need its own schema change and Plan Mode round.
 */
export async function listFeaturedProducts(
  limit = 3,
): Promise<ProductListItem[]> {
  const products = await prisma.product.findMany({
    where: await storefrontProductWhere(),
    orderBy: SHOP_ORDER,
    take: limit,
    include: {
      images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      variants: { where: { status: "ACTIVE" }, include: { inventory: true } },
      reviews: { where: { isApproved: true }, select: { rating: true } },
    },
  });

  return withShopPrices(products.map(mapToListItem));
}
