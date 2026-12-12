import { prisma } from "@onwei/database";
import { mapImage, mapSpecs, mapVariant } from "./mapProduct";
import { mapCompareRows, mapFeatureChips, mapRatings } from "./productPageText";
import type { ProductDetail } from "./types";

/**
 * Full product detail for the PDP. Returns null for DRAFT, ARCHIVED,
 * soft-deleted, or unknown slugs alike, the page layer turns null into
 * notFound().
 */
export async function getActiveProductBySlug(
  slug: string,
): Promise<ProductDetail | null> {
  const product = await prisma.product.findFirst({
    where: { slug, status: "ACTIVE", deletedAt: null, giftOnly: false },
    include: {
      category: true,
      images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      variants: { where: { status: "ACTIVE" }, include: { inventory: true } },
    },
  });
  if (!product) return null;

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    category: {
      id: product.category.id,
      name: product.category.name,
      slug: product.category.slug,
      imageUrl: product.category.imageUrl,
      metaTitle: product.category.metaTitle,
      metaDescription: product.category.metaDescription,
    },
    images: product.images.map(mapImage),
    variants: product.variants.map(mapVariant),
    specs: mapSpecs(product.specs),
    whoThisIsFor: product.whoThisIsFor,
    careInstructions: product.careInstructions,
    ratings: mapRatings(product.ratings),
    ratingNote: product.ratingNote,
    countryOfOrigin: product.countryOfOrigin,
    preorderNote: product.preorderNote,
    shippingText: product.shippingText,
    compareRows: mapCompareRows(product.compareRows),
    trust: {
      heading: product.category.trustHeading,
      points: product.category.trustPoints,
    },
    highlightTags: product.highlightTags,
    onweiLoves: product.onweiLoves,
    subtitle: product.subtitle,
    featureChips: mapFeatureChips(product.featureChips),
    warrantyText: product.warrantyText,
    metaTitle: product.metaTitle,
    metaDescription: product.metaDescription,
  };
}
