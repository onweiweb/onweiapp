import { prisma } from "@onwei/database";
import { getStorefront, storefrontProductWhere } from "../preorders/storefront";
import { SHOP_ORDER } from "./shopOrder";
import { mapToListItem } from "./mapProduct";
import { withShopPrices } from "./productPage";

// The product list Meta reads for catalog ads, retargeting ("you looked at
// this mat") and shopping tags (owner, 2026-12-16). One row per product, with
// the product id as Meta's id: the same id our pixel and server send in
// content_ids, so Meta ties views and sales to the right product. Served as a
// CSV at /feeds/meta-catalog.csv (web); Commerce Manager reads it hourly.

export interface MetaCatalogRow {
  id: string;
  title: string;
  description: string;
  availability: "in stock" | "out of stock" | "preorder";
  condition: "new";
  /** "2999.00 INR": the MRP. */
  price: string;
  /** Today's price when lower (launch price, lap price), else empty. */
  sale_price: string;
  link: string;
  image_link: string;
  additional_image_link: string;
  brand: string;
  product_type: string;
  /** "2026-12-20T00:00+05:30" while pre-ordering, else empty. */
  availability_date: string;
}

export const META_CATALOG_COLUMNS: (keyof MetaCatalogRow)[] = [
  "id",
  "title",
  "description",
  "availability",
  "condition",
  "price",
  "sale_price",
  "link",
  "image_link",
  "additional_image_link",
  "brand",
  "product_type",
  "availability_date",
];

const money = (paise: number) => `${(paise / 100).toFixed(2)} INR`;

/** Plain text for Meta: no markdown or HTML marks, one line, 5000 at most. */
export function plainDescription(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/[*_#>`]+/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 5000);
}

function absolute(url: string, siteUrl: string): string {
  return /^https?:\/\//.test(url)
    ? url
    : `${siteUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

/**
 * Every product a shopper can see, as Meta catalog rows. Products without a
 * real photo are left out (Meta refuses rows with no image) and named in
 * `skipped` so staff know why.
 */
export async function buildMetaCatalog(siteUrl: string): Promise<{
  rows: MetaCatalogRow[];
  skipped: { id: string; name: string; reason: string }[];
}> {
  const [products, storefront] = await Promise.all([
    prisma.product.findMany({
      where: await storefrontProductWhere(),
      orderBy: SHOP_ORDER,
      include: {
        category: { select: { name: true } },
        images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
        variants: {
          where: { status: "ACTIVE" },
          include: { inventory: true },
        },
        reviews: { where: { isApproved: true }, select: { rating: true } },
      },
    }),
    getStorefront(),
  ]);
  const priced = await withShopPrices(products.map(mapToListItem));
  const priceOf = new Map(priced.map((p) => [p.id, p]));
  const preordering = storefront.state === "PREORDER_OPEN";
  const shipDate = storefront.campaign?.expectedShipDate ?? null;

  const rows: MetaCatalogRow[] = [];
  const skipped: { id: string; name: string; reason: string }[] = [];
  for (const product of products) {
    const item = priceOf.get(product.id);
    const photos = product.images.filter((i) => !i.isPlaceholder);
    if (!item || product.variants.length === 0) {
      skipped.push({
        id: product.id,
        name: product.name,
        reason: "no options",
      });
      continue;
    }
    if (photos.length === 0) {
      skipped.push({ id: product.id, name: product.name, reason: "no photo" });
      continue;
    }
    const selling = item.priceRangeMinorUnits.min;
    const mrp = Math.max(item.mrpMinorUnits ?? 0, selling);
    const onPreorder =
      preordering && storefront.campaignProductIds.includes(product.id);
    rows.push({
      id: product.id,
      title: product.name.slice(0, 200),
      description:
        plainDescription(product.description) ||
        plainDescription(product.subtitle) ||
        product.name,
      availability: onPreorder
        ? "preorder"
        : item.inStock
          ? "in stock"
          : "out of stock",
      condition: "new",
      price: money(mrp),
      sale_price: selling < mrp ? money(selling) : "",
      link: `${siteUrl}/product/${product.slug}`,
      image_link: absolute(photos[0]!.url, siteUrl),
      additional_image_link: photos
        .slice(1, 11)
        .map((p) => absolute(p.url, siteUrl))
        .join(","),
      brand: "Onwei",
      product_type: product.category.name,
      availability_date:
        onPreorder && shipDate
          ? `${shipDate.toISOString().slice(0, 10)}T00:00+05:30`
          : "",
    });
  }
  return { rows, skipped };
}

/** The rows as CSV, quoted where needed (Meta reads RFC 4180). */
export function metaCatalogCsv(rows: MetaCatalogRow[]): string {
  const cell = (value: string) =>
    /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  return [
    META_CATALOG_COLUMNS.join(","),
    ...rows.map((row) =>
      META_CATALOG_COLUMNS.map((c) => cell(row[c])).join(","),
    ),
  ].join("\n");
}
