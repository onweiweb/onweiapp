import { prisma, type Prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listProductOffers } from "./productOffers";

// The Offers & gifts row only lists codes staff ticked, that are on and in
// date, and that cover this product; never personal codes (2026-12-14).
describe.skipIf(!process.env.DATABASE_URL)(
  "listProductOffers",
  { timeout: 180000 },
  () => {
    const tag = crypto.randomUUID().slice(0, 6).toUpperCase();
    // Made-up ids: these products are in no pre-order campaign, so the
    // row is worked out for a normal order.
    const product = { id: `offers-${tag}`, categoryId: `cat-${tag}` };
    const ids: Record<string, string> = {};

    async function coupon(
      name: string,
      data: Partial<Prisma.CouponCreateInput> = {},
    ) {
      const row = await prisma.coupon.create({
        data: {
          code: `T${tag}${name}`,
          showOnProductPage: true,
          rules: { create: { type: "PERCENTAGE", config: { percentage: 10 } } },
          ...data,
        },
      });
      ids[name] = row.id;
    }

    beforeAll(async () => {
      await coupon("SHOWN");
      await coupon("HIDDEN", { showOnProductPage: false });
      await coupon("PERSONAL", {
        audience: "SPECIFIC",
        allowedContacts: ["someone@example.com"],
      });
      await coupon("OTHERPRODUCT", {
        scope: "PRODUCTS",
        productIds: ["someone-else"],
      });
      await coupon("MYCATEGORY", {
        scope: "CATEGORIES",
        categoryIds: [product.categoryId],
      });
      await coupon("EXPIRED", { endsAt: new Date(Date.now() - 60000) });
      await coupon("OFF", { isActive: false });
      await coupon("PREORDERONLY", { appliesTo: "PREORDERS" });
      await coupon("INSIDERS", {
        audience: "INSIDERS",
        autoApply: true,
        minOrderValue: 2000,
      });
    }, 180000);

    afterAll(async () => {
      const all = Object.values(ids);
      await prisma.discountRule.deleteMany({
        where: { couponId: { in: all } },
      });
      await prisma.coupon.deleteMany({ where: { id: { in: all } } });
    }, 180000);

    it("lists only ticked codes that cover this product today", async () => {
      const offers = await listProductOffers(product);
      const mine = offers
        .filter((offer) => offer.id.startsWith("coupon-"))
        .map((offer) => offer.id.slice("coupon-".length))
        .filter((id) => Object.values(ids).includes(id));
      expect(mine.sort()).toEqual(
        [ids.SHOWN, ids.MYCATEGORY, ids.INSIDERS].sort(),
      );

      const shown = offers.find((o) => o.id === `coupon-${ids.SHOWN}`)!;
      expect(shown).toMatchObject({
        kind: "CODE",
        code: `T${tag}SHOWN`,
        tag: "10% off",
        locked: null,
      });

      const insiders = offers.find((o) => o.id === `coupon-${ids.INSIDERS}`)!;
      expect(insiders).toMatchObject({
        kind: "AUTO",
        code: null,
        locked: "Insiders only",
      });
      expect(insiders.detail).toBe(
        "10% off · on ₹2,000+ · applied in your bag",
      );
    });
  },
);
