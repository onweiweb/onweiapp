import { withShopPrices } from "./productPage";
import { prisma } from "@onwei/database";
import { SHOP_ORDER } from "./shopOrder";
import { mapToListItem } from "./mapProduct";
import { storefrontProductWhere } from "../preorders/storefront";
import { sortProductList } from "./helpers";
import type { ProductSort } from "./helpers";
import type { ProductListItem } from "./types";

/**
 * Every storefront-visible product across all categories, backs "Shop All"
 * / /collection/all, since there's no "All" Category row in the schema.
 */
export async function listAllActiveProducts(
  sort: ProductSort = "featured",
): Promise<ProductListItem[]> {
  const products = await prisma.product.findMany({
    where: await storefrontProductWhere(),
    orderBy: SHOP_ORDER,
    include: {
      images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      variants: { where: { status: "ACTIVE" }, include: { inventory: true } },
      reviews: { where: { isApproved: true }, select: { rating: true } },
    },
  });

  return sortProductList(
    await withShopPrices(products.map(mapToListItem)),
    sort,
  );
}
