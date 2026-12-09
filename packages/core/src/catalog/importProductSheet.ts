import { prisma, Prisma } from "@onwei/database";
import { upsertRedirect } from "../admin/redirect";
import { ensureStockRows } from "../admin/inventory";
import type { SheetProduct } from "./productSheet";

// A slow connection must not cut a product's save in half.
const TX = { timeout: 120_000, maxWait: 30_000 };

export interface ImportPlan {
  categorySlug: string;
  products: SheetProduct[];
}

export interface ImportOptions {
  /** Write to the database; without it nothing changes (a dry run). */
  apply: boolean;
  /** Make the products live; default leaves new ones as drafts. */
  live: boolean;
  /** Soft delete every other shoppable product (gift-only ones stay). */
  removeOthers: boolean;
  /** Put this many in stock at the main warehouse (dev only). */
  stock?: number;
  /** Add the products to the active pre-order campaign. */
  addToCampaign: boolean;
}

/**
 * Loads the client's product sheets (owner, 2026-12-09: the Pilates mats and
 * Pickleball paddles are the real catalog). Updates a product with the same
 * page address, otherwise creates it. Price: the sheet's MRP is the product
 * price; the launch discount is an automatic offer on Coupons and discounts
 * (owner, 2026-12-10), so the sheet's discounted price is only shown in the
 * log as a check. Returns lines describing
 * every change, so a dry run shows what would happen.
 */
export async function importProductSheets(
  plans: ImportPlan[],
  options: ImportOptions,
): Promise<string[]> {
  const log: string[] = [];
  const keepSlugs = new Set(
    plans.flatMap((p) => p.products.map((x) => x.slug)),
  );
  const importedIds: string[] = [];

  for (const plan of plans) {
    let category = await prisma.category.findUnique({
      where: { slug: plan.categorySlug },
    });
    if (!category) {
      const name =
        plan.categorySlug[0]!.toUpperCase() + plan.categorySlug.slice(1);
      log.push(`Create the category ${name}`);
      if (options.apply)
        category = await prisma.category.create({
          data: { name, slug: plan.categorySlug },
        });
      else category = { id: "", name } as typeof category & object;
    }
    if (!category) continue;

    for (const item of plan.products) {
      const existing = await prisma.product.findUnique({
        where: { slug: item.slug },
        select: { id: true, status: true, deletedAt: true },
      });
      const status =
        options.live ||
        (existing && !existing.deletedAt && existing.status === "ACTIVE")
          ? "ACTIVE"
          : "DRAFT";
      log.push(
        `${existing ? "Update" : "Create"} ${item.name} in ${category.name} (${status === "ACTIVE" ? "live" : "draft"}), MRP ${item.mrp} (sheet's discounted price ${item.discounted}), ${item.faqs.length} FAQs`,
      );
      if (!options.apply) continue;

      const data = {
        name: item.name,
        categoryId: category.id,
        status: status as "ACTIVE" | "DRAFT",
        deletedAt: null,
        subtitle: item.subtitle || null,
        description: item.description || null,
        featureChips: item.featureChips as unknown as Prisma.InputJsonValue,
        warrantyText: item.warrantyText || null,
        preorderNote: item.preorderNote || null,
        ratings: item.ratings.length
          ? (item.ratings as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        ratingNote: item.ratingNote || null,
        specs: item.specs as unknown as Prisma.InputJsonValue,
        whoThisIsFor: item.whoThisIsFor || null,
        careInstructions: item.careInstructions || null,
        shippingText: item.shippingText || null,
        compareRows: item.compareRows as unknown as Prisma.InputJsonValue,
      };
      const product = await prisma.$transaction(async (tx) => {
        const product = await tx.product.upsert({
          where: { slug: item.slug },
          create: { slug: item.slug, ...data },
          update: data,
        });
        const sku = `ONW-${item.slug.toUpperCase()}`.slice(0, 48);
        const variants = await tx.productVariant.findMany({
          where: { productId: product.id },
          select: { id: true },
        });
        if (variants.length === 0) {
          await tx.productVariant.create({
            data: {
              productId: product.id,
              sku,
              attributes: {},
              price: item.mrp,
              compareAtPrice: null,
            },
          });
        } else {
          await tx.productVariant.updateMany({
            where: { productId: product.id },
            data: { price: item.mrp, compareAtPrice: null },
          });
        }
        await tx.faq.deleteMany({ where: { productId: product.id } });
        await tx.faq.createMany({
          data: item.faqs.map((faq, index) => ({
            ...faq,
            productId: product.id,
            sortOrder: index,
          })),
        });
        await tx.auditLog.create({
          data: {
            actorType: "SYSTEM",
            action: existing
              ? "product.import.update"
              : "product.import.create",
            entityType: "Product",
            entityId: product.id,
            afterState: { source: "product sheet", slug: item.slug },
          },
        });
        return product;
      }, TX);
      importedIds.push(product.id);

      if (options.stock !== undefined) {
        const warehouse = await prisma.warehouse.findFirst({
          where: { name: "Onwei Main Warehouse" },
        });
        const variant = await prisma.productVariant.findFirst({
          where: { productId: product.id },
        });
        if (warehouse && variant)
          await prisma.inventory.upsert({
            where: {
              productVariantId_warehouseId: {
                productVariantId: variant.id,
                warehouseId: warehouse.id,
              },
            },
            create: {
              productVariantId: variant.id,
              warehouseId: warehouse.id,
              quantityOnHand: options.stock,
            },
            update: { quantityOnHand: options.stock },
          });
      }
    }
  }

  // Every imported size gets a stock row, so it shows on Inventory.
  if (options.apply) {
    const made = await ensureStockRows();
    if (made) log.push(`Added ${made} empty stock rows for Inventory`);
  }

  if (options.removeOthers) {
    const others = await prisma.product.findMany({
      where: {
        deletedAt: null,
        giftOnly: false,
        slug: { notIn: [...keepSlugs] },
      },
      include: { category: { select: { slug: true } } },
    });
    for (const other of others) {
      log.push(`Remove ${other.name} (/product/${other.slug})`);
      if (!options.apply) continue;
      await prisma.$transaction(async (tx) => {
        await tx.product.update({
          where: { id: other.id },
          data: { deletedAt: new Date(), status: "ARCHIVED" },
        });
        await tx.auditLog.create({
          data: {
            actorType: "SYSTEM",
            action: "product.delete",
            entityType: "Product",
            entityId: other.id,
            beforeState: { slug: other.slug, status: other.status },
            afterState: { source: "product sheet import" },
          },
        });
      }, TX);
      // Old links land on the category instead of a dead page.
      await upsertRedirect(
        `/product/${other.slug}`,
        `/collection/${other.category.slug}`,
      ).catch(() => undefined);
    }
  }

  const campaign = await prisma.preorderCampaign.findFirst({
    where: { isActive: true },
    orderBy: { startsAt: "desc" },
  });
  if (campaign && (options.addToCampaign || options.removeOthers)) {
    const live = await prisma.product.findMany({
      where: { id: { in: campaign.productIds }, deletedAt: null },
      select: { id: true },
    });
    const ids = new Set(live.map((p) => p.id));
    if (options.addToCampaign) importedIds.forEach((id) => ids.add(id));
    log.push(
      `Pre-order campaign "${campaign.name}": ${ids.size} products${options.addToCampaign ? " (the imported ones added)" : ""}`,
    );
    if (options.apply)
      await prisma.preorderCampaign.update({
        where: { id: campaign.id },
        data: { productIds: [...ids] },
      });
  }

  // Each sport's trust strip comes from its own sheet.
  for (const plan of plans) {
    const source = plan.products.find((p) => p.trustPoints.length > 0);
    if (!source) continue;
    log.push(
      `Trust strip for ${plan.categorySlug}: "${source.trustHeading}", ${source.trustPoints.length} points`,
    );
    if (options.apply)
      await prisma.category.updateMany({
        where: { slug: plan.categorySlug },
        data: {
          trustHeading: source.trustHeading || null,
          trustPoints: source.trustPoints,
        },
      });
  }

  return log;
}
