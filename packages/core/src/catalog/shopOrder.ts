import { prisma } from "@onwei/database";
import { writeAuditLog } from "../admin/auditLog";
import type { AuditActor } from "../admin/types";

export { DEFAULT_PICK_LABEL, orderByLowestPrice } from "./shopOrderSort";

/**
 * The order products show in on the shop (admin Products > Order on the
 * shop, owner 2026-12-12): `shopPosition` first, newest first on ties, so
 * products nobody has placed yet keep the old order.
 */
export const SHOP_ORDER = [
  { shopPosition: "asc" as const },
  { createdAt: "desc" as const },
];

/**
 * Saves a category's order: each product gets its position in `productIds`.
 * Every id must be a product of that category (gift-only ones aside), and all
 * of them must be there, so a stale admin page can't half-reorder a list.
 */
export async function saveShopOrder(
  categoryId: string,
  productIds: string[],
  actor: AuditActor,
): Promise<{ ok: true } | { ok: false; reason: "MISMATCH" }> {
  return prisma.$transaction(async (tx) => {
    const current = await tx.product.findMany({
      // Gift-only products are never shown to shoppers, so they aren't placed.
      where: { categoryId, deletedAt: null, giftOnly: false },
      select: { id: true, shopPosition: true },
      orderBy: SHOP_ORDER,
    });
    const ids = new Set(current.map((p) => p.id));
    if (
      productIds.length !== ids.size ||
      new Set(productIds).size !== productIds.length ||
      productIds.some((id) => !ids.has(id))
    ) {
      return { ok: false as const, reason: "MISMATCH" as const };
    }
    for (const [index, id] of productIds.entries()) {
      await tx.product.update({
        where: { id },
        data: { shopPosition: index + 1 },
      });
    }
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "product.shopOrder",
        entityType: "Category",
        entityId: categoryId,
        beforeState: { order: current.map((p) => p.id) },
        afterState: { order: productIds },
      },
      tx,
    );
    return { ok: true as const };
  });
}

/** Turns the "Onwei loves" pill on or off for one product. */
export async function setOnweiLoves(
  productId: string,
  on: boolean,
  actor: AuditActor,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const before = await tx.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { onweiLoves: true },
    });
    if (!before) return false;
    await tx.product.update({
      where: { id: productId },
      data: { onweiLoves: on },
    });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "product.onweiLoves",
        entityType: "Product",
        entityId: productId,
        beforeState: before,
        afterState: { onweiLoves: on },
      },
      tx,
    );
    return true;
  });
}
