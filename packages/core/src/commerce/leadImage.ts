import type { Prisma } from "@onwei/database";

// The photo a line shows: the variant's own first photo, else the product's
// first. Placeholder rows never count. Shared by the bag and orders.

const firstImages = {
  orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
} satisfies Prisma.ProductImageFindManyArgs;

export const leadImageInclude = {
  images: firstImages,
  product: { select: { name: true, images: firstImages } },
} satisfies Prisma.ProductVariantInclude;

interface ImageRow {
  url: string;
  isPlaceholder: boolean;
}

export function leadImageUrl(variant: {
  images: ImageRow[];
  product: { images: ImageRow[] };
}): string | null {
  const own = variant.images.find((image) => !image.isPlaceholder);
  if (own) return own.url;
  return (
    variant.product.images.find((image) => !image.isPlaceholder)?.url ?? null
  );
}
