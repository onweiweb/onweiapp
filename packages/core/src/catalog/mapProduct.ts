import {
  derivePriceRangeMinorUnits,
  deriveInStock,
  pickLeadImage,
  toMinorUnits,
} from "./helpers";
import type {
  ProductImageDTO,
  ProductListItem,
  ProductSpec,
  ProductVariantDTO,
  ReviewSummary,
} from "./types";

/**
 * Structural shape this module needs from a Prisma `Product` query result,
 * not a Prisma.ProductGetPayload<...> generic, so callers stay decoupled
 * from the exact `include` shape as long as it fetches these fields.
 */
export interface ProductWithCatalogRelations {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  // Optional so older fixtures still type-check, the real query returns it.
  highlightTags?: readonly string[];
  onweiLoves?: boolean;
  images: readonly {
    url: string;
    altText: string | null;
    isPlaceholder: boolean;
  }[];
  variants: readonly {
    id: string;
    sku: string;
    attributes: unknown;
    price: { toNumber(): number };
    compareAtPrice: { toNumber(): number } | null;
    inventory: readonly { quantityOnHand: number; quantityReserved: number }[];
  }[];
  reviews?: readonly { rating: number }[];
}

export function summarizeProductReviews(
  reviews: readonly { rating: number }[] | undefined,
): ReviewSummary | null {
  if (!reviews || reviews.length === 0) return null;
  const total = reviews.reduce((sum, review) => sum + review.rating, 0);
  return { average: total / reviews.length, count: reviews.length };
}

export function mapImage(image: {
  url: string;
  altText: string | null;
  isPlaceholder: boolean;
}): ProductImageDTO {
  return {
    url: image.url,
    altText: image.altText,
    isPlaceholder: image.isPlaceholder,
  };
}

/** `ProductVariant.attributes` is a Json column, defensively coerced like
 * mapSpecs below, falling back to an empty object on an unexpected shape
 * instead of trusting a raw `as Record<string, string>` cast (a non-string
 * value or a non-object shape would otherwise flow straight through to the
 * variant picker UI uncaught). */
export function mapAttributes(attributes: unknown): Record<string, string> {
  if (
    typeof attributes !== "object" ||
    attributes === null ||
    Array.isArray(attributes)
  ) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (typeof value === "string") result[key] = value;
  }
  return result;
}

export function mapVariant(
  variant: ProductWithCatalogRelations["variants"][number],
): ProductVariantDTO {
  return {
    id: variant.id,
    sku: variant.sku,
    attributes: mapAttributes(variant.attributes),
    priceMinorUnits: toMinorUnits(variant.price),
    compareAtPriceMinorUnits: variant.compareAtPrice
      ? toMinorUnits(variant.compareAtPrice)
      : null,
    inStock: deriveInStock(variant.inventory),
  };
}

/** `Product.specs` is a nullable Json column, defensively coerced, same
 * pragmatic-cast convention as `mapVariant`'s `attributes`, but falls back
 * to an empty list rather than crashing the PDP on an unexpected shape. */
export function mapSpecs(specs: unknown): ProductSpec[] {
  if (!Array.isArray(specs)) return [];
  return specs.filter(
    (entry): entry is ProductSpec =>
      typeof entry === "object" &&
      entry !== null &&
      typeof (entry as ProductSpec).label === "string" &&
      typeof (entry as ProductSpec).value === "string",
  );
}

export function mapToListItem(
  product: ProductWithCatalogRelations,
): ProductListItem {
  const images = product.images.map(mapImage);
  const variants = product.variants.map(mapVariant);

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    image: pickLeadImage(images),
    priceRangeMinorUnits: derivePriceRangeMinorUnits(variants),
    inStock: variants.some((variant) => variant.inStock),
    reviewSummary: summarizeProductReviews(product.reviews),
    highlightTags: [...(product.highlightTags ?? [])],
    onweiLoves: product.onweiLoves ?? false,
  };
}
