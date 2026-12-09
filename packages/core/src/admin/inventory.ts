import { prisma } from "@onwei/database";
import { writeAuditLog } from "./auditLog";
import type { AdjustInventoryInput, AuditActor } from "./types";

/**
 * Applies a signed quantity change to a variant's stock at a warehouse,
 * writes an InventoryLog row (the append-only history the storefront never
 * reads but ops needs for "why is this number what it is"), and an
 * AuditLog row (per docs/DATABASE_SCHEMA.md, inventory changes always get
 * one). The mutation itself is a single atomic `UPDATE ... WHERE qty + delta
 * >= 0` (via `updateMany`'s row-count guard) rather than a read-compute-write,
 * so two concurrent adjustments can't lose an update or push stock negative.
 */
export async function adjustInventory(
  input: AdjustInventoryInput,
  actor: AuditActor,
) {
  const updateResult = await prisma.inventory.updateMany({
    where: {
      productVariantId: input.productVariantId,
      warehouseId: input.warehouseId,
      quantityOnHand: { gte: -input.delta },
    },
    data: { quantityOnHand: { increment: input.delta } },
  });

  if (updateResult.count === 0) {
    const existing = await prisma.inventory.findUnique({
      where: {
        productVariantId_warehouseId: {
          productVariantId: input.productVariantId,
          warehouseId: input.warehouseId,
        },
      },
    });
    if (!existing) {
      throw new Error(
        "No inventory row for that variant/warehouse combination.",
      );
    }
    throw new Error(
      `Adjustment would take on-hand stock negative (currently ${existing.quantityOnHand}, delta ${input.delta}).`,
    );
  }

  // The inventory row's own mutation already committed atomically above;
  // reading it back and writing its InventoryLog + AuditLog entries in one
  // transaction just means a failed log write can't leave the change
  // unlogged, not that the stock mutation itself is at risk.
  const inventory = await prisma.$transaction(async (tx) => {
    const row = await tx.inventory.findUniqueOrThrow({
      where: {
        productVariantId_warehouseId: {
          productVariantId: input.productVariantId,
          warehouseId: input.warehouseId,
        },
      },
      include: { productVariant: true },
    });
    const beforeQuantity = row.quantityOnHand - input.delta;

    await tx.inventoryLog.create({
      data: {
        productVariantId: row.productVariantId,
        variantSku: row.productVariant.sku,
        changeQty: input.delta,
        reason: input.reason,
        actorType: "STAFF",
        actorId: actor.staffUserId,
      },
    });

    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "inventory.adjust",
        entityType: "Inventory",
        entityId: row.id,
        beforeState: { quantityOnHand: beforeQuantity },
        afterState: {
          quantityOnHand: row.quantityOnHand,
          reason: input.reason,
        },
      },
      tx,
    );

    return row;
  });

  return inventory;
}

/** Flat variant x warehouse stock list for the admin inventory screen. */
export interface InventoryListOptions {
  lowStockOnly?: boolean;
  /** Product name or SKU. */
  search?: string;
  categoryId?: string;
  /** "out": nothing on hand; "low": at or under its reorder level. */
  stock?: "low" | "out";
  /** "gift": gift-only items (mystery boxes); "sale": items shoppers buy. */
  kind?: "gift" | "sale";
}

export async function listInventory(options: InventoryListOptions = {}) {
  const search = options.search?.trim();
  const rows = await prisma.inventory.findMany({
    // Deleted products no longer count toward stock lists or "running low".
    where: {
      productVariant: {
        product: {
          deletedAt: null,
          ...(options.categoryId ? { categoryId: options.categoryId } : {}),
          ...(options.kind ? { giftOnly: options.kind === "gift" } : {}),
        },
        ...(search
          ? {
              OR: [
                { sku: { contains: search, mode: "insensitive" } },
                {
                  product: { name: { contains: search, mode: "insensitive" } },
                },
              ],
            }
          : {}),
      },
      ...(options.stock === "out" ? { quantityOnHand: { lte: 0 } } : {}),
    },
    include: {
      productVariant: { include: { product: true } },
      warehouse: true,
    },
    orderBy: { productVariant: { sku: "asc" } },
  });

  // Comparing two columns isn't something Prisma can filter on.
  if (!options.lowStockOnly && options.stock !== "low") return rows;
  return rows.filter((row) => row.quantityOnHand <= row.reorderThreshold);
}

const MAIN_WAREHOUSE = "Onwei Main Warehouse";

/** The warehouse new stock rows go in: the main one, else the first real one. */
async function defaultWarehouseId(): Promise<string> {
  const warehouses = await prisma.warehouse.findMany({
    select: { id: true, name: true },
  });
  const main =
    warehouses.find((w) => w.name === MAIN_WAREHOUSE) ??
    warehouses.find((w) => !/^test/i.test(w.name));
  if (main) return main.id;
  return (await prisma.warehouse.create({ data: { name: MAIN_WAREHOUSE } })).id;
}

/**
 * Gives every size or colour of a live or draft product a stock row (0 on
 * hand) if it has none, so it shows on the Inventory page and staff can add
 * stock. Before 2026-12-10 only the seed made these rows, so products added
 * in admin or by the sheet import never showed up there. Safe to run any
 * number of times. Returns how many rows it made.
 */
export async function ensureStockRows(productId?: string): Promise<number> {
  const missing = await prisma.productVariant.findMany({
    where: {
      inventory: { none: {} },
      product: { deletedAt: null, ...(productId ? { id: productId } : {}) },
    },
    select: { id: true },
  });
  if (missing.length === 0) return 0;
  const warehouseId = await defaultWarehouseId();
  const made = await prisma.inventory.createMany({
    data: missing.map((v) => ({ productVariantId: v.id, warehouseId })),
    skipDuplicates: true,
  });
  return made.count;
}
