import { prisma } from "@onwei/database";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { markOrderPaid, placeOrder } from "../commerce/orders";
import {
  addToCart,
  getCartView,
  quickAddProduct,
  setCartQuantity,
} from "../commerce/cart";
import { updateSiteSetting } from "../settings/siteSetting";
import { listGiftableItems } from "./giftItems";
import { listActiveProductsByCategorySlug } from "../catalog/listActiveProductsByCategorySlug";
import {
  listCategoryComparison,
  listComparableProducts,
} from "../catalog/listComparableProducts";
import { previewPreorderJourney } from "./journey";
import {
  canStartPreorderMode,
  getStorefront,
  storefrontProductWhere,
} from "./storefront";
import { getPreorderOverview, savePreorderCampaign } from "./index";

// Runs the whole pre-order path against the dev database: Insiders only,
// fill the bag, pay in full (stock sold). Razorpay is faked by stubbing
// fetch. Everything made here is removed afterwards.

const TAG = `pre-${crypto.randomUUID().slice(0, 8)}`;
const razorpay = { keyId: "rzp_test_fake", keySecret: "fake_secret" };

function istToday(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

describe.skipIf(!process.env.DATABASE_URL)(
  "pre-orders (integration)",
  // The dev database is far away (about 0.4s a query from a laptop).
  { timeout: 240000 },
  () => {
    let staffUserId: string;
    let categoryId: string;
    let productId: string;
    let variantId: string;
    let boxProductId: string;
    let boxVariantId: string;
    let warehouseId: string;
    let campaignId: string;
    let previousActive: string[] = [];
    let previousMode: "ADD" | "BEST" | null = null;
    let previousSiteMode: "WAITLIST" | "PREORDERS" | "LIVE" | null = null;
    const customerIds: string[] = [];
    let counter = 0;

    // Mocks are reset between tests (vitest config), so stub before each.
    beforeEach(() => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const target = String(url);
        if (target.includes("/payments/") && !target.endsWith("/refund")) {
          return new Response(
            JSON.stringify({
              id: target.split("/payments/")[1],
              order_id: "x",
              amount: 50000,
              currency: "INR",
              status: "captured",
              method: "upi",
              fee: 1180,
              tax: 180,
            }),
            { status: 200 },
          );
        }
        if (target.endsWith("/orders")) {
          const body = JSON.parse(String((init as RequestInit).body)) as {
            amount: number;
            receipt: string;
          };
          return new Response(
            JSON.stringify({
              id: `order_${TAG}_${++counter}`,
              amount: body.amount,
              currency: "INR",
              receipt: body.receipt,
              status: "created",
            }),
            { status: 200 },
          );
        }
        throw new Error(`unexpected fetch ${target}`);
      });
    });

    beforeAll(async () => {
      staffUserId = (await prisma.staffUser.findFirstOrThrow()).id;
      previousActive = (
        await prisma.preorderCampaign.findMany({
          where: { isActive: true },
          select: { id: true },
        })
      ).map((c) => c.id);
      const setting = await prisma.insiderSetting.findUnique({
        where: { id: "singleton" },
      });
      previousMode = setting?.stackMode ?? null;
      await prisma.insiderSetting.upsert({
        where: { id: "singleton" },
        create: { id: "singleton", stackMode: "ADD" },
        update: { stackMode: "ADD" },
      });
      await prisma.storeSetting.upsert({
        where: { id: "singleton" },
        create: { id: "singleton" },
        update: {},
      });

      const category = await prisma.category.create({
        data: { name: "Pre cat", slug: TAG },
      });
      categoryId = category.id;
      const product = await prisma.product.create({
        data: {
          name: "Pre Paddle",
          slug: TAG,
          categoryId,
          status: "ACTIVE",
          gstRate: 18,
        },
      });
      productId = product.id;
      variantId = (
        await prisma.productVariant.create({
          data: {
            productId,
            sku: `PRE-${TAG}`,
            attributes: { color: "Lime" },
            price: 4000,
          },
        })
      ).id;
      const box = await prisma.product.create({
        data: {
          name: "Mystery box",
          slug: `${TAG}-box`,
          categoryId,
          status: "ACTIVE",
          giftOnly: true,
        },
      });
      boxProductId = box.id;
      boxVariantId = (
        await prisma.productVariant.create({
          data: {
            productId: box.id,
            sku: `BOX-${TAG}`,
            attributes: {},
            price: 1000,
          },
        })
      ).id;
      warehouseId = (
        await prisma.warehouse.create({ data: { name: `Pre ${TAG}` } })
      ).id;
      await prisma.inventory.createMany({
        data: [
          { productVariantId: variantId, warehouseId, quantityOnHand: 20 },
          { productVariantId: boxVariantId, warehouseId, quantityOnHand: 0 },
        ],
      });

      const saved = await savePreorderCampaign(
        {
          name: `Test ${TAG}`,
          isActive: true,
          startDate: istToday(),
          expectedShipDate: null,
          productIds: [productId],
          insiderGiftVariantId: null,
          tiers: [
            {
              label: "Tier 1",
              days: 7,
              percent: 15,
              giftVariantId: boxVariantId,
              giftLabel: "Tier 1 mystery box",
            },
            {
              label: "Tier 2",
              days: 7,
              percent: 10,
              giftVariantId: null,
              giftLabel: null,
            },
          ],
        },
        { staffUserId },
      );
      if (!saved.ok) throw new Error(JSON.stringify(saved.errors));
      campaignId = saved.id;

      // Reserving needs the site in pre-order mode.
      previousSiteMode =
        (
          await prisma.siteSetting.findUnique({
            where: { id: "singleton" },
            select: { siteMode: true },
          })
        )?.siteMode ?? null;
      await prisma.siteSetting.update({
        where: { id: "singleton" },
        data: { siteMode: "PREORDERS" },
      });
    }, 240000);

    afterAll(async () => {
      vi.restoreAllMocks();
      const orders = await prisma.order.findMany({
        where: { customerId: { in: customerIds } },
        select: { id: true },
      });
      const orderIds = orders.map((o) => o.id);
      await prisma.refund.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.couponRedemption.deleteMany({
        where: { orderId: { in: orderIds } },
      });
      await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderDiscount.deleteMany({
        where: { orderId: { in: orderIds } },
      });
      await prisma.orderStatusHistory.deleteMany({
        where: { orderId: { in: orderIds } },
      });
      await prisma.orderItem.deleteMany({
        where: { orderId: { in: orderIds } },
      });
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      await prisma.waitlistEntry.deleteMany({
        where: { email: { startsWith: `${TAG}-` } },
      });
      await prisma.cartItem.deleteMany({
        where: { cart: { customerId: { in: customerIds } } },
      });
      await prisma.cart.deleteMany({
        where: { customerId: { in: customerIds } },
      });
      await prisma.address.deleteMany({
        where: { customerId: { in: customerIds } },
      });
      await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
      await prisma.preorderCampaign.deleteMany({ where: { id: campaignId } });
      if (previousSiteMode)
        await prisma.siteSetting.update({
          where: { id: "singleton" },
          data: { siteMode: previousSiteMode },
        });
      if (previousActive.length)
        await prisma.preorderCampaign.updateMany({
          where: { id: { in: previousActive } },
          data: { isActive: true },
        });
      if (previousMode)
        await prisma.insiderSetting.update({
          where: { id: "singleton" },
          data: { stackMode: previousMode },
        });
      await prisma.auditLog.deleteMany({
        where: {
          entityId: {
            in: [campaignId, productId, ...orderIds].filter(
              (id): id is string => Boolean(id),
            ),
          },
        },
      });
      const variants = [variantId, boxVariantId];
      await prisma.inventoryLog.deleteMany({
        where: { productVariantId: { in: variants } },
      });
      await prisma.inventory.deleteMany({
        where: { productVariantId: { in: variants } },
      });
      await prisma.productVariant.deleteMany({
        where: { id: { in: variants } },
      });
      await prisma.product.deleteMany({
        where: { id: { in: [productId, boxProductId] } },
      });
      await prisma.category.deleteMany({ where: { id: categoryId } });
      await prisma.warehouse.deleteMany({ where: { id: warehouseId } });
    }, 240000);

    /** A signed-in customer; an approved Insider unless `insider` is false. */
    async function makeCustomer(insider = true) {
      const email = `${TAG}-${customerIds.length}@example.test`;
      const customer = await prisma.customer.create({
        data: { email, emailVerifiedAt: new Date(), name: "Pre Buyer" },
      });
      customerIds.push(customer.id);
      if (insider)
        await prisma.waitlistEntry.create({
          data: {
            fullName: "Pre Buyer",
            email,
            phone: `+9198${Math.floor(10000000 + Math.random() * 89999999)}`,
            consentVersion: "test",
            status: "APPROVED",
            insiderCode: `T${TAG}${customerIds.length}`.toUpperCase(),
          },
        });
      const address = await prisma.address.create({
        data: {
          customerId: customer.id,
          type: "SHIPPING",
          fullName: "Pre Buyer",
          phone: "+919876543210",
          line1: "1 Test Road",
          city: "Mumbai",
          state: "Maharashtra",
          postalCode: "400050",
          country: "IN",
          isDefault: true,
        },
      });
      return { id: customer.id, addressId: address.id };
    }

    async function setStock(onHand: number, boxes = 0) {
      await prisma.inventory.update({
        where: {
          productVariantId_warehouseId: {
            productVariantId: variantId,
            warehouseId,
          },
        },
        data: { quantityOnHand: onHand, quantityReserved: 0 },
      });
      await prisma.inventory.update({
        where: {
          productVariantId_warehouseId: {
            productVariantId: boxVariantId,
            warehouseId,
          },
        },
        data: { quantityOnHand: boxes, quantityReserved: 0 },
      });
    }

    async function stockOf(id: string) {
      return prisma.inventory.findUniqueOrThrow({
        where: {
          productVariantId_warehouseId: { productVariantId: id, warehouseId },
        },
      });
    }

    async function preorder(quantity: number) {
      const buyer = await makeCustomer();
      const owner = { customerId: buyer.id };
      const added = await addToCart(owner, variantId, quantity);
      if (!added.ok) throw new Error(added.reason);
      const view = await getCartView(owner);
      if (!view.preorder) throw new Error("not a pre-order bag");
      const placed = await placeOrder({
        customerId: buyer.id,
        addressId: buyer.addressId,
        paymentMethod: "RAZORPAY",
        expectedTotal: view.pricing.total,
        razorpay,
      });
      if (!placed.ok) throw new Error(placed.reason);
      const paid = await markOrderPaid({
        razorpayOrderId: placed.razorpay!.orderId,
        paymentId: `pay_${TAG}_${++counter}`,
        amountPaise: placed.total,
        razorpay,
      });
      return { buyer, view, preorder: view.preorder, placed, paid };
    }

    it("is open for the campaign product only, and a normal bag while the site is live", async () => {
      const storefront = await getStorefront();
      expect(storefront.state).toBe("PREORDER_OPEN");
      expect(storefront.campaignProductIds).toEqual([productId]);
      const listed = await prisma.product.findMany({
        where: await storefrontProductWhere(),
        select: { id: true },
      });
      expect(listed.map((p) => p.id)).toEqual([productId]);

      const owner = { customerId: null, guestToken: `live-${TAG}` };
      await prisma.siteSetting.update({
        where: { id: "singleton" },
        data: { siteMode: "LIVE" },
      });
      try {
        await addToCart(owner, variantId, 1);
        const view = await getCartView(owner);
        expect(view.preorder).toBeNull();
        expect(view.lines).toHaveLength(1);
      } finally {
        await prisma.cartItem.deleteMany({
          where: { cart: { guestToken: owner.guestToken } },
        });
        await prisma.cart.deleteMany({
          where: { guestToken: owner.guestToken },
        });
        await prisma.siteSetting.update({
          where: { id: "singleton" },
          data: { siteMode: "PREORDERS" },
        });
      }
    });

    it("takes only campaign products in the bag, and shuts it when no lap runs", async () => {
      const buyer = await makeCustomer();
      const owner = { customerId: buyer.id };
      try {
        expect(await addToCart(owner, boxVariantId, 1)).toEqual({
          ok: false,
          reason: "PREORDER_ONLY",
        });
        expect(await addToCart(owner, variantId, 1)).toMatchObject({
          ok: true,
        });
        expect(await quickAddProduct(owner, productId)).toMatchObject({
          ok: true,
        });
        const open = await getCartView(owner);
        expect(open.preorder).not.toBeNull();
        expect(open.canCheckout).toBe(true);

        await prisma.preorderCampaign.update({
          where: { id: campaignId },
          data: { isActive: false },
        });
        try {
          expect(await setCartQuantity(owner, variantId, 3)).toEqual({
            ok: false,
            reason: "PREORDER_ONLY",
          });
          const shut = await getCartView(owner);
          expect(shut.preorderOnly).toBe(true);
          expect(shut.canCheckout).toBe(false);
        } finally {
          await prisma.preorderCampaign.update({
            where: { id: campaignId },
            data: { isActive: true },
          });
        }
      } finally {
        await prisma.cartItem.deleteMany({
          where: { cart: { customerId: buyer.id } },
        });
      }
    });

    it("Insider week lets only Insiders check out, a public lap lets everyone", async () => {
      const guest = { customerId: null, guestToken: `guest-${TAG}` };
      const setInsiderWeek = (on: boolean) =>
        prisma.preorderTier.updateMany({
          where: { campaignId, position: 1 },
          data: { insidersOnly: on },
        });
      try {
        // Tier 1 as a public lap: anyone can check out.
        expect(await addToCart(guest, variantId, 1)).toMatchObject({
          ok: true,
        });
        const outsider = await makeCustomer(false);
        await addToCart({ customerId: outsider.id }, variantId, 1);
        const publicView = await getCartView({ customerId: outsider.id });
        expect(publicView.insidersOnly).toBe(false);
        expect(publicView.canCheckout).toBe(true);
        expect(publicView.preorder?.percent).toBe(15);

        // Tier 1 as Insider week: only Insiders.
        await setInsiderWeek(true);
        const guestView = await getCartView(guest);
        expect(guestView.insidersOnly).toBe(true);
        expect(guestView.canCheckout).toBe(false);
        const outsiderView = await getCartView({ customerId: outsider.id });
        expect(outsiderView.insidersOnly).toBe(true);
        expect(outsiderView.canCheckout).toBe(false);
        // They see no lap price they can't buy at.
        expect(outsiderView.preorder?.percent).toBe(0);

        // A waiting application isn't an Insider yet.
        const waiting = await makeCustomer();
        await prisma.waitlistEntry.updateMany({
          where: { email: `${TAG}-${customerIds.length - 1}@example.test` },
          data: { status: "APPLIED" },
        });
        expect(
          (await getCartView({ customerId: waiting.id })).insidersOnly,
        ).toBe(true);

        // An Insider in Insider week pays the lap percent only.
        const member = await makeCustomer();
        await addToCart({ customerId: member.id }, variantId, 1);
        const memberView = await getCartView({ customerId: member.id });
        expect(memberView.insidersOnly).toBe(false);
        expect(memberView.pricing.insiderApplied).toBe(false);
        expect(memberView.pricing.preorderApplied).toBe(true);
      } finally {
        await setInsiderWeek(false);
        await prisma.cartItem.deleteMany({
          where: {
            cart: {
              OR: [
                { guestToken: guest.guestToken },
                { customerId: { in: customerIds } },
              ],
            },
          },
        });
      }
    });

    it("empties every bag when the site switches to pre-order mode", async () => {
      const guestToken = `bag-${TAG}`;
      await prisma.siteSetting.update({
        where: { id: "singleton" },
        data: { siteMode: "LIVE" },
      });
      const cart = await prisma.cart.create({
        data: {
          guestToken,
          couponCodes: ["SAVE10"],
          items: { create: { productVariantId: variantId, quantity: 1 } },
        },
      });
      try {
        await updateSiteSetting({ siteMode: "PREORDERS" }, { staffUserId });
        expect(
          await prisma.cartItem.count({ where: { cartId: cart.id } }),
        ).toBe(0);
        const after = await prisma.cart.findUniqueOrThrow({
          where: { id: cart.id },
        });
        expect(after.couponCodes).toEqual([]);
        expect(await canStartPreorderMode()).toBe(true);
      } finally {
        await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
        await prisma.cart.delete({ where: { id: cart.id } });
        await prisma.siteSetting.update({
          where: { id: "singleton" },
          data: { siteMode: "PREORDERS" },
        });
      }
    });

    it("prices the bag with the lap discount and its gifts", async () => {
      const buyer = await makeCustomer();
      const owner = { customerId: buyer.id };
      await addToCart(owner, variantId, 2);
      const view = await getCartView(owner);
      // Two items, one lap gift: it's one per order.
      expect(view.preorder).toMatchObject({
        tierLabel: "Tier 1",
        productTotal: 800000,
      });
      expect(view.preorder!.gifts).toMatchObject([
        { variantId: boxVariantId, quantity: 1, reason: "Tier 1 mystery box" },
      ]);
      expect(view.canCheckout).toBe(true);
    });

    // Owner, 2026-12-23: the comparison table showed MRPs and the size
    // picker list prices while cards showed the lap price. Every place a
    // shopper sees a price must say the same, and nothing is discounted twice.
    it("shows the same price on cards, comparison tables, the size picker and the bag", async () => {
      const specs = [
        { label: "Weight", value: "220g" },
        { label: "Core", value: "16mm" },
      ];
      await prisma.product.update({
        where: { id: productId },
        data: { specs },
      });
      const sibling = await prisma.product.create({
        data: {
          name: "Pre Paddle Two",
          slug: `${TAG}-two`,
          categoryId,
          status: "ACTIVE",
          gstRate: 18,
          specs,
          variants: {
            create: [
              { sku: `TWO-A-${TAG}`, attributes: { size: "S" }, price: 3000 },
              { sku: `TWO-B-${TAG}`, attributes: { size: "L" }, price: 3500 },
            ],
          },
        },
      });
      const campaign = await prisma.preorderCampaign.findUniqueOrThrow({
        where: { id: campaignId },
        select: { productIds: true },
      });
      await prisma.preorderCampaign.update({
        where: { id: campaignId },
        data: { productIds: [...campaign.productIds, sibling.id] },
      });
      try {
        const listed = await listActiveProductsByCategorySlug(TAG);
        const card = new Map(
          listed!.products.map((p) => [
            p.slug,
            { price: p.priceRangeMinorUnits.min, mrp: p.mrpMinorUnits },
          ]),
        );
        // The lap takes 15% or 10% off: below the list price, not twice.
        const main = card.get(TAG)!;
        expect(main.price).toBeLessThan(400000);
        expect(main.price).toBeGreaterThanOrEqual(400000 * 0.85);
        expect(main.mrp).toBe(400000);

        const table = await listCategoryComparison(TAG);
        expect(table.map((p) => p.slug).sort()).toEqual(
          [TAG, `${TAG}-two`].sort(),
        );
        for (const column of table) {
          expect(column.priceMinorUnits).toBe(card.get(column.slug)!.price);
          expect(column.mrpMinorUnits).toBe(card.get(column.slug)!.mrp);
        }
        const [pdpSibling] = await listComparableProducts(productId, 2);
        expect(pdpSibling!.priceMinorUnits).toBe(card.get(`${TAG}-two`)!.price);

        // Not an Insider: the public price.
        const buyer = await makeCustomer(false);
        const picker = await quickAddProduct(
          { customerId: buyer.id },
          sibling.id,
        );
        expect(picker).toMatchObject({ ok: false, reason: "NEEDS_CHOICE" });
        const cheapest = Math.min(
          ...(
            picker as { variants: { priceMinorUnits: number }[] }
          ).variants.map((v) => v.priceMinorUnits),
        );
        expect(cheapest).toBe(card.get(`${TAG}-two`)!.price);

        await addToCart({ customerId: buyer.id }, variantId, 1);
        const bag = await getCartView({ customerId: buyer.id });
        const line = bag.lines.find((l) => l.variantId === variantId)!;
        expect(line.total).toBe(main.price);
      } finally {
        await prisma.preorderCampaign.update({
          where: { id: campaignId },
          data: { productIds: campaign.productIds },
        });
        await prisma.productVariant.deleteMany({
          where: { productId: sibling.id },
        });
        await prisma.product.delete({ where: { id: sibling.id } });
        await prisma.product.update({
          where: { id: productId },
          data: { specs: [] },
        });
      }
    });

    it("previews each tier's price for everyone and for Insiders", async () => {
      const preview = await previewPreorderJourney({
        variantId,
        tiers: [
          { label: "Tier 1", percent: 15 },
          { label: "Tier 2", percent: 10 },
        ],
      });
      expect(preview?.price).toBe(400000);
      const [one, two] = preview!.tiers;
      expect(one!.everyone!.total).toBeLessThan(two!.everyone!.total);
      expect(one!.insider.total).toBeLessThanOrEqual(one!.everyone!.total);
    });

    it("prices Insider week at the lap percent only, and not for the public", async () => {
      const preview = await previewPreorderJourney({
        variantId,
        tiers: [
          { label: "Insider week", percent: 20, insidersOnly: true },
          { label: "Lap 2", percent: 20 },
        ],
      });
      const [week, lap] = preview!.tiers;
      expect(week!.everyone).toBeNull();
      // Same 20% lap: Insider week has no Insider % on top, a public lap does.
      expect(week!.insider.total).toBeGreaterThan(lap!.insider.total);
    });

    it("gives every gift option its value", async () => {
      const box = (await listGiftableItems()).find(
        (g) => g.id === boxVariantId,
      );
      expect(box?.value).toBe(100000);
    });

    it("charges the full total, confirms the order and sells the stock", async () => {
      await setStock(3, 0);
      const first = await preorder(2);
      expect(first.placed).toMatchObject({ ok: true });
      expect(first.placed.razorpay!.amount).toBe(first.view.pricing.total);
      expect(first.paid).toMatchObject({ ok: true, status: "CONFIRMED" });
      expect(await stockOf(variantId)).toMatchObject({
        quantityOnHand: 1,
        quantityReserved: 0,
      });
      expect(
        await prisma.cartItem.count({
          where: { cart: { customerId: first.buyer.id } },
        }),
      ).toBe(0);
      const order = await prisma.order.findUniqueOrThrow({
        where: { id: first.placed.orderId },
      });
      expect(order).toMatchObject({ kind: "PREORDER", status: "CONFIRMED" });
      // No boxes in stock: the order goes ahead, flagged for staff.
      expect(order.needsAttention).toMatch(/out of stock/);

      // Only 1 left: a second Insider can't take 2.
      const buyer = await makeCustomer();
      expect(
        await addToCart({ customerId: buyer.id }, variantId, 2),
      ).toMatchObject({
        ok: true,
        quantity: 1,
        limited: true,
      });

      const overview = await getPreorderOverview(campaignId);
      expect(overview.orders).toBeGreaterThanOrEqual(1);
      expect(overview.collected).toBeGreaterThanOrEqual(
        first.view.pricing.total,
      );
    });
  },
);
