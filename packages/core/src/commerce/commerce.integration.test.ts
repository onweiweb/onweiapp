import { createHmac } from "node:crypto";
import { prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  addToCart,
  applyCartCode,
  getCartView,
  mergeGuestCart,
  quickAddProduct,
} from "./cart";
import { deleteCoupon, saveCoupon, type CouponDraft } from "./couponBuilder";
import { markOrderPaid, placeOrder, releaseExpiredOrders } from "./orders";
import { getCustomerOrder } from "./account";
import { cancelOrderByStaff, markCodCollected } from "./adminOrders";
import { clearStoreSettingsCache } from "./storeSettings";
import {
  markReturnReceived,
  approveReturnRequest,
  refundReturn,
  requestReturn,
} from "./returns";
import { verifyRazorpayPaymentSignature } from "../payments/razorpay";

// Customer emails are recorded, not sent.
const emails = vi.hoisted(() => [] as { to: string; subject: string }[]);
vi.mock("@onwei/emails", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@onwei/emails")>();
  return {
    ...actual,
    sendEmailSafely: async (to: string, email: { subject: string }) => {
      emails.push({ to, subject: email.subject });
      return true;
    },
  };
});

// Everything here is test data (example.test emails, "test-" slugs) and is
// removed afterwards. Online payments are faked by stubbing fetch, so no
// request reaches Razorpay.

const TAG = `t${Date.now()}`;
const razorpay = { keyId: "rzp_test_fake", keySecret: "fake_secret" };

function draft(overrides: Partial<CouponDraft>): CouponDraft {
  return {
    code: `${TAG}-C`.toUpperCase(),
    description: null,
    isActive: true,
    give: { type: "PERCENTAGE", percent: 10 },
    maxDiscount: null,
    scope: "CART",
    categoryIds: [],
    productIds: [],
    excludeSaleItems: false,
    audience: "EVERYONE",
    allowedContacts: [],
    minOrderValue: null,
    minItems: null,
    usageLimit: null,
    perCustomerLimit: null,
    startsAt: null,
    endsAt: null,
    autoApply: false,
    combinableWithCoupons: false,
    prepaidOnly: false,
    showOnProductPage: false,
    priority: 0,
    appliesTo: "ORDERS",
    ...overrides,
  };
}

describe.skipIf(!process.env.DATABASE_URL)(
  "commerce (integration)",
  { timeout: 60000 },
  () => {
    let staffUserId: string;
    let categoryId: string;
    let productId: string;
    let variantId: string;
    let warehouseId: string;
    const customerIds: string[] = [];
    const couponIds: string[] = [];

    async function makeCustomer(): Promise<{ id: string; addressId: string }> {
      const n = customerIds.length;
      const customer = await prisma.customer.create({
        data: {
          email: `${TAG}-${n}@example.test`,
          emailVerifiedAt: new Date(),
          name: "Test Buyer",
        },
      });
      customerIds.push(customer.id);
      const address = await prisma.address.create({
        data: {
          customerId: customer.id,
          type: "SHIPPING",
          fullName: "Test Buyer",
          phone: "+919876543210",
          line1: "14 Test Road",
          city: "Mumbai",
          state: "Maharashtra",
          postalCode: "400050",
          country: "IN",
          isDefault: true,
        },
      });
      return { id: customer.id, addressId: address.id };
    }

    async function stock(): Promise<{ onHand: number; reserved: number }> {
      const row = await prisma.inventory.findUniqueOrThrow({
        where: {
          productVariantId_warehouseId: {
            productVariantId: variantId,
            warehouseId,
          },
        },
      });
      return { onHand: row.quantityOnHand, reserved: row.quantityReserved };
    }

    async function setStock(onHand: number) {
      await prisma.inventory.update({
        where: {
          productVariantId_warehouseId: {
            productVariantId: variantId,
            warehouseId,
          },
        },
        data: { quantityOnHand: onHand, quantityReserved: 0 },
      });
    }

    let stubCounter = 0;
    function stubRazorpay() {
      return vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (url, init) => {
          const target = String(url);
          if (target.endsWith("/orders")) {
            const body = JSON.parse(String((init as RequestInit).body)) as {
              amount: number;
              receipt: string;
            };
            const n = ++stubCounter;
            return new Response(
              JSON.stringify({
                id: `order_${TAG}_${n}`,
                amount: body.amount,
                currency: "INR",
                receipt: body.receipt,
                status: "created",
              }),
              { status: 200 },
            );
          }
          // The clean-up asks Razorpay for an order's payment attempts
          // before cancelling it: none here.
          if (/\/orders\/[^/]+\/payments$/.test(target)) {
            return new Response(JSON.stringify({ items: [] }), { status: 200 });
          }
          if (target.includes("/refund")) {
            const body = JSON.parse(String((init as RequestInit).body)) as {
              amount: number;
            };
            const n = ++stubCounter;
            return new Response(
              JSON.stringify({
                id: `rfnd_${TAG}_${n}`,
                payment_id: "x",
                amount: body.amount,
                status: "processed",
              }),
              { status: 200 },
            );
          }
          throw new Error(`unexpected fetch ${target}`);
        });
    }

    // These run the normal shop, so the dev site must not be in pre-order
    // mode while they run; the old mode is put back afterwards.
    let previousMode: "WAITLIST" | "PREORDERS" | "LIVE" | null = null;
    let previousCod = true;

    beforeAll(async () => {
      const setting = await prisma.siteSetting.findUnique({
        where: { id: "singleton" },
        select: { siteMode: true },
      });
      previousMode = setting?.siteMode ?? null;
      if (previousMode === "PREORDERS")
        await prisma.siteSetting.update({
          where: { id: "singleton" },
          data: { siteMode: "LIVE" },
        });
      staffUserId = (await prisma.staffUser.findFirstOrThrow()).id;
      const category = await prisma.category.create({
        data: { name: "Test cat", slug: `test-${TAG}` },
      });
      categoryId = category.id;
      const product = await prisma.product.create({
        data: {
          name: "Test Paddle",
          slug: `test-${TAG}`,
          categoryId,
          status: "ACTIVE",
          gstRate: 18,
        },
      });
      productId = product.id;
      const variant = await prisma.productVariant.create({
        data: {
          productId,
          sku: `TEST-${TAG}`,
          attributes: { color: "Lime", size: "Small" },
          price: 1000,
        },
      });
      variantId = variant.id;
      const warehouse = await prisma.warehouse.create({
        data: { name: `Test ${TAG}` },
      });
      warehouseId = warehouse.id;
      await prisma.inventory.create({
        data: { productVariantId: variantId, warehouseId, quantityOnHand: 10 },
      });
      const store = await prisma.storeSetting.upsert({
        where: { id: "singleton" },
        create: { id: "singleton" },
        update: {},
      });
      // The COD tests need cash on delivery on; staff may have it off in dev.
      previousCod = store.codEnabled;
      if (!store.codEnabled)
        await prisma.storeSetting.update({
          where: { id: "singleton" },
          data: { codEnabled: true },
        });
    });

    afterAll(async () => {
      vi.restoreAllMocks();
      if (previousMode === "PREORDERS")
        await prisma.siteSetting.update({
          where: { id: "singleton" },
          data: { siteMode: "PREORDERS" },
        });
      if (!previousCod)
        await prisma.storeSetting.update({
          where: { id: "singleton" },
          data: { codEnabled: false },
        });
      const orders = await prisma.order.findMany({
        where: { customerId: { in: customerIds } },
        select: { id: true },
      });
      const orderIds = orders.map((o) => o.id);
      await prisma.refund.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.returnRequest.deleteMany({
        where: { orderId: { in: orderIds } },
      });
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
      await prisma.cartItem.deleteMany({
        where: { productVariantId: variantId },
      });
      await prisma.cart.deleteMany({
        where: {
          OR: [
            { customerId: { in: customerIds } },
            { guestToken: { startsWith: TAG } },
          ],
        },
      });
      await prisma.address.deleteMany({
        where: { customerId: { in: customerIds } },
      });
      await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
      await prisma.discountRule.deleteMany({
        where: { couponId: { in: couponIds } },
      });
      await prisma.coupon.deleteMany({ where: { id: { in: couponIds } } });
      await prisma.inventoryLog.deleteMany({
        where: { productVariantId: variantId },
      });
      await prisma.inventory.deleteMany({
        where: { productVariantId: variantId },
      });
      await prisma.productVariant.deleteMany({ where: { id: variantId } });
      await prisma.product.deleteMany({ where: { id: productId } });
      await prisma.category.deleteMany({ where: { id: categoryId } });
      await prisma.warehouse.deleteMany({ where: { id: warehouseId } });
    });

    it("merges a guest cart into the customer's cart at sign-in", async () => {
      await setStock(10);
      const buyer = await makeCustomer();
      await addToCart({ guestToken: `${TAG}-guest` }, variantId, 2);
      await addToCart({ customerId: buyer.id }, variantId, 1);
      await mergeGuestCart(`${TAG}-guest`, buyer.id);
      const view = await getCartView({ customerId: buyer.id });
      expect(view.lines[0]?.quantity).toBe(3);
      expect(
        await prisma.cart.count({ where: { guestToken: `${TAG}-guest` } }),
      ).toBe(0);
    });

    it("places a COD order: confirmed, stock sold, coupon use confirmed, cart emptied", async () => {
      await setStock(10);
      const coupon = await saveCoupon(
        draft({ code: `${TAG}-COD`, usageLimit: 1 }),
        { staffUserId },
      );
      if (!coupon.ok) throw new Error(JSON.stringify(coupon.errors));
      couponIds.push(coupon.id);

      const buyer = await makeCustomer();
      await addToCart({ customerId: buyer.id }, variantId, 1);
      const applied = await applyCartCode(
        { customerId: buyer.id },
        `${TAG}-cod`,
      );
      expect(applied.ok).toBe(true);
      const view = await getCartView(
        { customerId: buyer.id },
        { paymentMethod: "COD" },
      );
      // 1000 - 10% = 900, below 999 so delivery 99, COD 49.
      expect(view.pricing.total).toBe(90000 + 9900 + 4900);

      const result = await placeOrder({
        customerId: buyer.id,
        addressId: buyer.addressId,
        paymentMethod: "COD",
        expectedTotal: view.pricing.total,
        razorpay: null,
      });
      expect(result.ok ? true : result.reason).toBe(true);
      if (!result.ok) return;
      const order = await prisma.order.findUniqueOrThrow({
        where: { id: result.orderId },
        include: { items: true, discounts: true },
      });
      expect(order.status).toBe("CONFIRMED");
      expect(order.items[0]?.productName).toBe("Test Paddle");
      expect(order.discounts[0]?.code).toBe(`${TAG}-COD`.toUpperCase());
      expect(await stock()).toEqual({ onHand: 9, reserved: 0 });
      expect(
        await prisma.couponRedemption.count({
          where: { couponId: coupon.id, status: "CONFIRMED" },
        }),
      ).toBe(1);
      expect((await getCartView({ customerId: buyer.id })).lines).toHaveLength(
        0,
      );

      // The single use is gone for the next customer.
      const next = await makeCustomer();
      await addToCart({ customerId: next.id }, variantId, 1);
      const second = await applyCartCode({ customerId: next.id }, `${TAG}-cod`);
      expect(second).toMatchObject({ ok: false, problem: "NOT_VALID" });
    });

    it("refuses to place an order when the total changed since the review", async () => {
      await setStock(10);
      const buyer = await makeCustomer();
      await addToCart({ customerId: buyer.id }, variantId, 1);
      const result = await placeOrder({
        customerId: buyer.id,
        addressId: buyer.addressId,
        paymentMethod: "COD",
        expectedTotal: 1,
        razorpay: null,
      });
      expect(result).toMatchObject({ ok: false, reason: "PRICE_CHANGED" });
      expect(
        await prisma.order.count({ where: { customerId: buyer.id } }),
      ).toBe(0);
    });

    it("online order: holds stock, confirms once, ignores a repeat confirmation", async () => {
      await setStock(5);
      const fetchStub = stubRazorpay();
      const buyer = await makeCustomer();
      await addToCart({ customerId: buyer.id }, variantId, 2);
      const view = await getCartView(
        { customerId: buyer.id },
        { paymentMethod: "RAZORPAY" },
      );
      const result = await placeOrder({
        customerId: buyer.id,
        addressId: buyer.addressId,
        paymentMethod: "RAZORPAY",
        expectedTotal: view.pricing.total,
        razorpay,
      });
      expect(result.ok).toBe(true);
      if (!result.ok || !result.razorpay) return;
      expect(await stock()).toEqual({ onHand: 5, reserved: 2 });

      const signature = createHmac("sha256", razorpay.keySecret)
        .update(`${result.razorpay.orderId}|pay_${TAG}_1`)
        .digest("hex");
      expect(
        verifyRazorpayPaymentSignature(
          {
            orderId: result.razorpay.orderId,
            paymentId: `pay_${TAG}_1`,
            signature,
          },
          razorpay.keySecret,
        ),
      ).toBe(true);

      const first = await markOrderPaid({
        razorpayOrderId: result.razorpay.orderId,
        paymentId: `pay_${TAG}_1`,
        amountPaise: result.total,
        method: "upi",
        razorpay,
      });
      const again = await markOrderPaid({
        razorpayOrderId: result.razorpay.orderId,
        paymentId: `pay_${TAG}_1`,
        amountPaise: result.total,
        method: "upi",
        razorpay,
      });
      expect(first).toMatchObject({ ok: true, status: "CONFIRMED" });
      expect(again).toMatchObject({ ok: true, status: "ALREADY_CONFIRMED" });
      expect(await stock()).toEqual({ onHand: 3, reserved: 0 });
      expect(
        await prisma.payment.count({ where: { orderId: result.orderId } }),
      ).toBe(1);
      fetchStub.mockRestore();
    });

    it("confirms once and refunds nothing when the same payment is reported at the same moment", async () => {
      await setStock(5);
      const fetchStub = stubRazorpay();
      const buyer = await makeCustomer();
      await addToCart({ customerId: buyer.id }, variantId, 1);
      const view = await getCartView(
        { customerId: buyer.id },
        { paymentMethod: "RAZORPAY" },
      );
      const result = await placeOrder({
        customerId: buyer.id,
        addressId: buyer.addressId,
        paymentMethod: "RAZORPAY",
        expectedTotal: view.pricing.total,
        razorpay,
      });
      if (!result.ok || !result.razorpay) throw new Error("order failed");
      // Checkout, payment.captured and order.paid, all at once.
      const report = () =>
        markOrderPaid({
          razorpayOrderId: result.razorpay!.orderId,
          paymentId: `pay_${TAG}_race`,
          amountPaise: result.total,
          method: "card",
          razorpay,
        });
      const outcomes = await Promise.all([report(), report(), report()]);
      const statuses = outcomes.map((o) => (o.ok ? o.status : o.reason));
      expect(statuses.filter((s) => s === "CONFIRMED")).toHaveLength(1);
      expect(statuses.filter((s) => s === "ALREADY_CONFIRMED")).toHaveLength(2);
      const order = await prisma.order.findUniqueOrThrow({
        where: { id: result.orderId },
        include: { refunds: true },
      });
      expect(order.status).toBe("CONFIRMED");
      expect(order.refunds).toHaveLength(0);
      expect(order.needsAttention).toBeNull();
      fetchStub.mockRestore();
    });

    it("releases an unpaid order after the hold, and flags (never refunds) a payment that arrives late", async () => {
      await setStock(5);
      const fetchStub = stubRazorpay();
      const buyer = await makeCustomer();
      await addToCart({ customerId: buyer.id }, variantId, 1);
      const view = await getCartView(
        { customerId: buyer.id },
        { paymentMethod: "RAZORPAY" },
      );
      const result = await placeOrder({
        customerId: buyer.id,
        addressId: buyer.addressId,
        paymentMethod: "RAZORPAY",
        expectedTotal: view.pricing.total,
        razorpay,
      });
      if (!result.ok || !result.razorpay) throw new Error("order failed");
      expect(await stock()).toEqual({ onHand: 5, reserved: 1 });

      await prisma.order.update({
        where: { id: result.orderId },
        data: { reservationExpiresAt: new Date(Date.now() - 1000) },
      });
      expect(
        await releaseExpiredOrders(new Date(), razorpay),
      ).toBeGreaterThanOrEqual(1);
      expect(await stock()).toEqual({ onHand: 5, reserved: 0 });
      expect(
        (
          await prisma.order.findUniqueOrThrow({
            where: { id: result.orderId },
          })
        ).status,
      ).toBe("CANCELLED");

      const late = await markOrderPaid({
        razorpayOrderId: result.razorpay.orderId,
        paymentId: `pay_${TAG}_late`,
        amountPaise: result.total,
        razorpay,
      });
      expect(late).toMatchObject({ ok: true, status: "NEEDS_REVIEW" });
      const order = await prisma.order.findUniqueOrThrow({
        where: { id: result.orderId },
        include: { refunds: true },
      });
      expect(order.needsAttention).toContain(
        "Paid after the order was cancelled",
      );
      expect(order.refunds).toHaveLength(0);
      expect(await stock()).toEqual({ onHand: 5, reserved: 0 });
      fetchStub.mockRestore();
    });

    it("part payment: advance online, rest at the door, advance refunded on cancel", async () => {
      await setStock(5);
      const before = await prisma.storeSetting.findUniqueOrThrow({
        where: { id: "singleton" },
      });
      await prisma.storeSetting.update({
        where: { id: "singleton" },
        data: { partCodEnabled: true, partCodAdvance: 199, partCodFee: 20 },
      });
      clearStoreSettingsCache();
      const fetchStub = stubRazorpay();
      try {
        // Order 1: pay the advance, ship, collect the rest.
        const buyer = await makeCustomer();
        await addToCart({ customerId: buyer.id }, variantId, 2);
        const view = await getCartView(
          { customerId: buyer.id },
          { paymentMethod: "PART_COD" },
        );
        expect(view.cash.partCod).toBeNull();
        expect(view.pricing.codFee).toBe(2000);
        expect(view.payNow).toBe(19900);
        expect(view.payOnDelivery).toBe(view.pricing.total - 19900);

        const result = await placeOrder({
          customerId: buyer.id,
          addressId: buyer.addressId,
          paymentMethod: "PART_COD",
          expectedTotal: view.pricing.total,
          razorpay,
        });
        expect(result.ok).toBe(true);
        if (!result.ok || !result.razorpay) return;
        expect(result.razorpay.amount).toBe(19900);
        const placed = await prisma.order.findUniqueOrThrow({
          where: { id: result.orderId },
        });
        expect(placed.status).toBe("PENDING");
        expect(placed.paymentMethod).toBe("COD");
        expect(placed.codAdvance.toNumber()).toBe(199);

        // Paying the full total instead of the advance never confirms it.
        const wrong = await markOrderPaid({
          razorpayOrderId: result.razorpay.orderId,
          paymentId: `pay_${TAG}_part_wrong`,
          amountPaise: result.total,
          method: "upi",
          razorpay,
        });
        expect(wrong).toMatchObject({ ok: false, reason: "AMOUNT_MISMATCH" });
        await prisma.payment.deleteMany({
          where: { providerPaymentId: `pay_${TAG}_part_wrong` },
        });
        await prisma.order.update({
          where: { id: result.orderId },
          data: { needsAttention: null },
        });

        const paid = await markOrderPaid({
          razorpayOrderId: result.razorpay.orderId,
          paymentId: `pay_${TAG}_part_1`,
          amountPaise: 19900,
          method: "upi",
          razorpay,
        });
        expect(paid).toMatchObject({ ok: true, status: "CONFIRMED" });
        const detail = await getCustomerOrder(buyer.id, result.orderNumber);
        expect(detail?.paymentLabel).toBe("Part payment, rest on delivery");
        expect(detail?.payOnDelivery).toBe(result.total - 19900);

        await prisma.order.update({
          where: { id: result.orderId },
          data: { status: "SHIPPED" },
        });
        await markCodCollected(result.orderId, { staffUserId });
        const cash = await prisma.payment.findFirstOrThrow({
          where: { orderId: result.orderId, provider: "cod" },
        });
        expect(Math.round(cash.amount.toNumber() * 100)).toBe(
          result.total - 19900,
        );

        // A full return after delivery: the advance back through Razorpay,
        // the cash part by UPI. A second press refunds nothing more.
        await prisma.order.update({
          where: { id: result.orderId },
          data: { status: "DELIVERED", deliveredAt: new Date() },
        });
        const delivered = await getCustomerOrder(buyer.id, result.orderNumber);
        const line = delivered!.items[0]!;
        const reasons = (
          await prisma.storeSetting.findUniqueOrThrow({
            where: { id: "singleton" },
          })
        ).returnReasons;
        const asked = await requestReturn({
          customerId: buyer.id,
          orderNumber: result.orderNumber,
          items: [{ orderItemId: line.id, quantity: 2 }],
          reason: reasons[0]!,
          resolution: "REFUND",
          payoutUpi: "test@okaxis",
        });
        expect(asked).toEqual({ ok: true, count: 1 });
        const request = await prisma.returnRequest.findFirstOrThrow({
          where: { orderId: result.orderId },
        });
        await approveReturnRequest(request.id, { staffUserId });
        await markReturnReceived(request.id, true, { staffUserId });
        expect(
          await refundReturn(request.id, { staffUserId }, razorpay),
        ).toEqual({ ok: true });
        const returnRefunds = await prisma.refund.findMany({
          where: { returnRequestId: request.id },
          orderBy: { createdAt: "asc" },
        });
        expect(
          returnRefunds.map((r) => [
            r.method,
            Math.round(r.amount.toNumber() * 100),
          ]),
        ).toEqual([
          ["RAZORPAY", 19900],
          [
            "MANUAL",
            Math.round(request.refundAmount!.toNumber() * 100) - 19900,
          ],
        ]);
        expect(
          (await refundReturn(request.id, { staffUserId }, razorpay)).ok,
        ).toBe(false);

        // Order 2: pay the advance, then staff cancel: the advance goes back.
        const second = await makeCustomer();
        await addToCart({ customerId: second.id }, variantId, 1);
        const view2 = await getCartView(
          { customerId: second.id },
          { paymentMethod: "PART_COD" },
        );
        const placed2 = await placeOrder({
          customerId: second.id,
          addressId: second.addressId,
          paymentMethod: "PART_COD",
          expectedTotal: view2.pricing.total,
          razorpay,
        });
        if (!placed2.ok || !placed2.razorpay) throw new Error("not placed");
        await markOrderPaid({
          razorpayOrderId: placed2.razorpay.orderId,
          paymentId: `pay_${TAG}_part_2`,
          amountPaise: 19900,
          method: "upi",
          razorpay,
        });
        const cancelled = await cancelOrderByStaff(
          placed2.orderId,
          "Customer changed their mind",
          { staffUserId },
          razorpay,
        );
        expect(cancelled.refunded).toBe(true);
        const refunds = await prisma.refund.findMany({
          where: { orderId: placed2.orderId },
        });
        expect(refunds.map((r) => r.amount.toNumber())).toEqual([199]);

        // Switched off for normal orders: refused.
        await prisma.storeSetting.update({
          where: { id: "singleton" },
          data: { partCodEnabled: false },
        });
        clearStoreSettingsCache();
        const third = await makeCustomer();
        await addToCart({ customerId: third.id }, variantId, 1);
        const view3 = await getCartView(
          { customerId: third.id },
          { paymentMethod: "PART_COD" },
        );
        expect(view3.cash.partCod).toBe("OFF");
        const refused = await placeOrder({
          customerId: third.id,
          addressId: third.addressId,
          paymentMethod: "PART_COD",
          expectedTotal: view3.pricing.total,
          razorpay,
        });
        expect(refused).toMatchObject({
          ok: false,
          reason: "COD_NOT_AVAILABLE",
        });
      } finally {
        fetchStub.mockRestore();
        await prisma.storeSetting.update({
          where: { id: "singleton" },
          data: {
            partCodEnabled: before.partCodEnabled,
            partCodAdvance: before.partCodAdvance,
            partCodFee: before.partCodFee,
          },
        });
        clearStoreSettingsCache();
      }
      // Many steps against the slow dev database.
    }, 400000);

    it("lets only one of two buyers take the last item", async () => {
      await setStock(1);
      const a = await makeCustomer();
      const b = await makeCustomer();
      await prisma.inventory.update({
        where: {
          productVariantId_warehouseId: {
            productVariantId: variantId,
            warehouseId,
          },
        },
        data: { quantityOnHand: 2 },
      });
      await addToCart({ customerId: a.id }, variantId, 1);
      await addToCart({ customerId: b.id }, variantId, 1);
      await setStock(1);
      const [va, vb] = await Promise.all([
        getCartView({ customerId: a.id }, { paymentMethod: "COD" }),
        getCartView({ customerId: b.id }, { paymentMethod: "COD" }),
      ]);
      const results = await Promise.all([
        placeOrder({
          customerId: a.id,
          addressId: a.addressId,
          paymentMethod: "COD",
          expectedTotal: va.pricing.total,
          razorpay: null,
        }),
        placeOrder({
          customerId: b.id,
          addressId: b.addressId,
          paymentMethod: "COD",
          expectedTotal: vb.pricing.total,
          razorpay: null,
        }),
      ]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok)[0]).toMatchObject({
        reason: "OUT_OF_STOCK",
      });
      expect(await stock()).toEqual({ onHand: 0, reserved: 0 });
    });

    it("returns: refund is what was paid, stock goes back once on receipt", async () => {
      await setStock(10);
      const buyer = await makeCustomer();
      await addToCart({ customerId: buyer.id }, variantId, 2);
      const view = await getCartView(
        { customerId: buyer.id },
        { paymentMethod: "COD" },
      );
      const placed = await placeOrder({
        customerId: buyer.id,
        addressId: buyer.addressId,
        paymentMethod: "COD",
        expectedTotal: view.pricing.total,
        razorpay: null,
      });
      if (!placed.ok) throw new Error("order failed");
      await prisma.order.update({
        where: { id: placed.orderId },
        data: { status: "DELIVERED", deliveredAt: new Date() },
      });
      const detail = await getCustomerOrder(buyer.id, placed.orderNumber);
      const item = detail!.items[0]!;
      expect(item.returnableQuantity).toBe(2);

      const settings = await prisma.storeSetting.findUniqueOrThrow({
        where: { id: "singleton" },
      });
      const noUpi = await requestReturn({
        customerId: buyer.id,
        orderNumber: placed.orderNumber,
        items: [{ orderItemId: item.id, quantity: 1 }],
        reason: settings.returnReasons[0]!,
        resolution: "REFUND",
      });
      expect(noUpi).toMatchObject({ ok: false, reason: "UPI_REQUIRED" });

      const asked = await requestReturn({
        customerId: buyer.id,
        orderNumber: placed.orderNumber,
        items: [{ orderItemId: item.id, quantity: 1 }],
        reason: settings.returnReasons[0]!,
        resolution: "REFUND",
        payoutUpi: "test@okaxis",
      });
      expect(asked).toEqual({ ok: true, count: 1 });
      const request = await prisma.returnRequest.findFirstOrThrow({
        where: { orderId: placed.orderId },
      });
      // Paid 2000 for two, so one unit refunds 1000.
      expect(Number(request.refundAmount)).toBe(1000);

      await approveReturnRequest(request.id, { staffUserId });
      expect(await stock()).toEqual({ onHand: 8, reserved: 0 });
      await Promise.allSettled([
        markReturnReceived(request.id, true, { staffUserId }),
        markReturnReceived(request.id, true, { staffUserId }),
      ]);
      expect(await stock()).toEqual({ onHand: 9, reserved: 0 });
      const refunded = await refundReturn(request.id, { staffUserId }, null);
      expect(refunded).toEqual({ ok: true });
      const refunds = await prisma.refund.findMany({
        where: { orderId: placed.orderId },
      });
      expect(refunds.map((r) => Number(r.amount))).toEqual([1000]);
      // One refund email, to the buyer, naming the amount.
      const refundEmails = emails.filter((e) =>
        e.subject.includes(placed.orderNumber),
      );
      expect(refundEmails).toEqual([
        {
          to: expect.stringMatching(/@example\.test$/),
          subject: `Your refund of ₹1,000 for Onwei order #${placed.orderNumber}`,
        },
      ]);
      // A second press refunds nothing and emails nothing.
      expect((await refundReturn(request.id, { staffUserId }, null)).ok).toBe(
        false,
      );
      expect(
        emails.filter((e) => e.subject.includes(placed.orderNumber)),
      ).toHaveLength(1);
    });

    it("deletes an unused coupon but keeps one that orders used", async () => {
      const unused = await saveCoupon(draft({ code: `${TAG}-DEL` }), {
        staffUserId,
      });
      if (!unused.ok) throw new Error(JSON.stringify(unused.errors));
      couponIds.push(unused.id);
      expect(await deleteCoupon(unused.id, { staffUserId })).toEqual({
        ok: true,
      });
      expect(await prisma.coupon.count({ where: { id: unused.id } })).toBe(0);

      const used = await prisma.coupon.findFirstOrThrow({
        where: { code: { equals: `${TAG}-COD`, mode: "insensitive" } },
      });
      expect(await deleteCoupon(used.id, { staffUserId })).toEqual({
        ok: false,
        reason: "USED",
      });
    });

    it("quick add puts a single-option product straight in the bag", async () => {
      await setStock(10);
      const result = await quickAddProduct(
        { guestToken: `${TAG}-quick` },
        productId,
      );
      expect(result.ok).toBe(true);
    });
  },
);
