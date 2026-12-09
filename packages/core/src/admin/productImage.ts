import { prisma } from "@onwei/database";
import { writeAuditLog } from "./auditLog";
import type { AuditActor } from "./types";

/**
 * Records an already-uploaded image (the Blob upload itself happens in the
 * API route, which has access to the request body, this just persists the
 * resulting URL). isPlaceholder is always false here: an admin-uploaded
 * photo is by definition not the storefront's placeholder fallback.
 */
export async function addProductImage(
  input: {
    productId: string;
    url: string;
    altText?: string | null;
    sortOrder?: number;
  },
  actor: AuditActor,
) {
  // New photos go to the end, so the main (first) photo never changes by
  // itself. Every upload used to be 0, so the order of equal photos was up
  // to the database and cards could show a different one from the page.
  const last = await prisma.productImage.aggregate({
    where: { productId: input.productId },
    _max: { sortOrder: true },
  });
  const image = await prisma.productImage.create({
    data: {
      productId: input.productId,
      url: input.url,
      altText: input.altText ?? null,
      sortOrder: input.sortOrder ?? (last._max.sortOrder ?? -1) + 1,
      isPlaceholder: false,
    },
  });

  await writeAuditLog({
    staffUserId: actor.staffUserId,
    action: "productImage.add",
    entityType: "ProductImage",
    entityId: image.id,
    afterState: image,
  });

  return image;
}

export async function removeProductImage(id: string, actor: AuditActor) {
  const before = await prisma.productImage.findUniqueOrThrow({
    where: { id },
  });

  await prisma.productImage.delete({ where: { id } });

  await writeAuditLog({
    staffUserId: actor.staffUserId,
    action: "productImage.remove",
    entityType: "ProductImage",
    entityId: id,
    beforeState: before,
  });
}

export async function reorderProductImages(
  productId: string,
  orderedImageIds: string[],
  actor: AuditActor,
) {
  await prisma.$transaction(
    orderedImageIds.map((id, index) =>
      prisma.productImage.update({
        where: { id },
        data: { sortOrder: index },
      }),
    ),
  );

  await writeAuditLog({
    staffUserId: actor.staffUserId,
    action: "productImage.reorder",
    entityType: "Product",
    entityId: productId,
    afterState: { orderedImageIds },
  });
}

/**
 * Makes one photo the product's main photo (the one on cards, the bag and
 * search): it moves to the front, the others keep their order behind it.
 * False when the photo isn't this product's.
 */
export async function setMainProductImage(
  productId: string,
  imageId: string,
  actor: AuditActor,
): Promise<boolean> {
  const images = await prisma.productImage.findMany({
    where: { productId },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  if (!images.some((image) => image.id === imageId)) return false;
  const ordered = [
    imageId,
    ...images.map((image) => image.id).filter((id) => id !== imageId),
  ];
  await prisma.$transaction(async (tx) => {
    for (const [index, id] of ordered.entries())
      await tx.productImage.update({
        where: { id },
        data: { sortOrder: index },
      });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "productImage.setMain",
        entityType: "Product",
        entityId: productId,
        afterState: { mainImageId: imageId, orderedImageIds: ordered },
      },
      tx,
    );
  });
  return true;
}
