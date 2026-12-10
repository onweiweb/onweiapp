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
import { cancelOrderByCustomer, refundOrderAmount } from "./adminOrders";
import {
  markOrderPaid,
  markRefundStatus,
  refundPayment,
  releaseExpiredOrdersDetailed,
} from "./orders";
import { recordRepayment } from "./repayment";
import { refundReturn } from "./returns";

// Money audit (2026-12-10). Each test was written to prove a problem found in
// the audit, then switched to the fixed behaviour once it was fixed.
// Dev database only. Razorpay is a stubbed fetch, emails and WhatsApp are
// recorded or switched off, so nothing real is sent. Test data is removed.

vi.mock("@onwei/emails", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@onwei/emails")>();
  return { ...actual, sendEmailSafely: async () => true };
});
vi.mock("../messaging/whatsapp/orderMessages", () => ({
  sendOrderWhatsApp: async () => null,
}));

const razorpay = { keyId: "rzp_test_fake", keySecret: "fake_secret" };

describe.skipIf(!process.env.DATABASE_URL)(
  "money flows audit (integration)",
  { timeout: 900000 },
  () => {
    const tag = `au${Date.now()}`;
    const ids = {
      customers: [] as string[],
      orders: [] as string[],
      category: "",
      product: "",
      variant: "",
      warehouse: "",
    };
    let refundCalls = 0;
    let staffId = "";
    let n = 0;

    // restoreMocks is on in the shared vitest config, so the fetch stub must
    // be put back before every test or real network calls would go out.
    beforeEach(() => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const target = String(url);
        if (target.includes("/refund")) {
          refundCalls++;
          const body = JSON.parse(String((init as RequestInit).body)) as {
            amount: number;
          };
          return new Response(
            JSON.stringify({
              id: `rfnd_${tag}_${refundCalls}`,
              payment_id: "x",
              amount: body.amount,
              status: "processed",
            }),
            { status: 200 },
          );
        }
        throw new Error(`unexpected fetch ${target}`);
      });
    });

    beforeAll(async () => {
      staffId = (await prisma.staffUser.findFirstOrThrow()).id;
      const category = await prisma.category.create({
        data: { name: `Test ${tag}`, slug: `test-${tag}` },
      });
      ids.category = category.id;
      const product = await prisma.product.create({
        data: {
          name: `Test ${tag}`,
          slug: `test-${tag}`,
          categoryId: category.id,
        },
      });
      ids.product = product.id;
      const variant = await prisma.productVariant.create({
        data: {
          productId: product.id,
          sku: `T-${tag}`,
          attributes: {},
          price: 1000,
        },
      });
      ids.variant = variant.id;
      const warehouse = await prisma.warehouse.create({
        data: { name: `Test ${tag}` },
      });
      ids.warehouse = warehouse.id;
      await prisma.inventory.create({
        data: {
          productVariantId: variant.id,
          warehouseId: warehouse.id,
          quantityOnHand: 50,
        },
      });
    });

    afterAll(async () => {
      vi.restoreAllMocks();
      const o = { orderId: { in: ids.orders } };
      await prisma.refund.deleteMany({ where: o });
      await prisma.returnRequest.deleteMany({ where: o });
      await prisma.payment.deleteMany({ where: o });
      await prisma.orderStatusHistory.deleteMany({ where: o });
      await prisma.orderItem.deleteMany({ where: o });
      await prisma.order.deleteMany({ where: { id: { in: ids.orders } } });
      await prisma.address.deleteMany({
        where: { customerId: { in: ids.customers } },
      });
      await prisma.customer.deleteMany({
        where: { id: { in: ids.customers } },
      });
      await prisma.inventoryLog.deleteMany({
        where: { productVariantId: ids.variant },
      });
      await prisma.inventory.deleteMany({
        where: { productVariantId: ids.variant },
      });
      await prisma.productVariant.deleteMany({ where: { id: ids.variant } });
      await prisma.product.deleteMany({ where: { id: ids.product } });
      await prisma.warehouse.deleteMany({ where: { id: ids.warehouse } });
      await prisma.category.deleteMany({ where: { id: ids.category } });
      await prisma.auditLog.deleteMany({
        where: { entityType: "Order", entityId: { in: ids.orders } },
      });
    });

    /** An online order of 2 x Rs 1000 (Rs 2000), with optional existing payments. */
    async function makeOrder(
      status: "PENDING" | "CONFIRMED" | "CANCELLED" | "DELIVERED",
      payments: { id: string; amountRupees: number; refunded?: number }[] = [],
    ) {
      const i = n++;
      const customer = await prisma.customer.create({
        data: {
          email: `${tag}-${i}@example.test`,
          emailVerifiedAt: new Date(),
        },
      });
      ids.customers.push(customer.id);
      const address = await prisma.address.create({
        data: {
          customerId: customer.id,
          type: "SHIPPING",
          fullName: "Test Buyer",
          phone: "+910000000000",
          line1: "1 Test Road",
          city: "Mumbai",
          state: "Maharashtra",
          postalCode: "400050",
          country: "IN",
        },
      });
      const order = await prisma.order.create({
        data: {
          orderNumber: `T${tag}${i}`.slice(0, 30),
          customerId: customer.id,
          status,
          paymentMethod: "RAZORPAY",
          razorpayOrderId: `order_${tag}_${i}`,
          paidAt: payments.length ? new Date() : null,
          subtotal: 2000,
          total: 2000,
          shippingAddressId: address.id,
          billingAddressId: address.id,
          contactEmail: `${tag}-${i}@example.test`,
          items: {
            create: {
              productVariantId: ids.variant,
              warehouseId: ids.warehouse,
              quantity: 2,
              unitPrice: 1000,
              totalAmount: 2000,
            },
          },
        },
      });
      ids.orders.push(order.id);
      for (const p of payments) {
        await prisma.payment.create({
          data: {
            orderId: order.id,
            provider: "razorpay",
            providerPaymentId: p.id,
            amount: p.amountRupees,
            refundedAmount: p.refunded ?? 0,
            status:
              (p.refunded ?? 0) === p.amountRupees ? "REFUNDED" : "SUCCESS",
          },
        });
      }
      return { customerId: customer.id, order };
    }

    it("refunds a 'pay again' order from the payment that still has money", async () => {
      // The exact state of the orders repaired today: original Rs 2000 payment
      // fully refunded by the old bug, then a pay-again payment of Rs 2000.
      const { order } = await makeOrder("CONFIRMED", [
        { id: `pay_${tag}_old`, amountRupees: 2000, refunded: 2000 },
      ]);
      await recordRepayment({
        orderId: order.id,
        paymentId: `pay_${tag}_new`,
        razorpayOrderId: null,
        amountPaise: 200000,
        method: "upi",
      });
      const before = refundCalls;
      const result = await refundOrderAmount(
        order.id,
        50000,
        "goodwill",
        { staffUserId: staffId },
        razorpay,
      );
      expect(result.ok).toBe(true);
      expect(refundCalls - before).toBe(1);
      const fresh = await prisma.payment.findFirstOrThrow({
        where: { providerPaymentId: `pay_${tag}_new` },
      });
      expect(fresh.refundedAmount.toNumber()).toBe(500);
    });

    it("cancelling an order paid twice refunds both payments", async () => {
      const { customerId, order } = await makeOrder("CONFIRMED", [
        { id: `pay_${tag}_a`, amountRupees: 2000 },
        { id: `pay_${tag}_b`, amountRupees: 2000 },
      ]);
      const before = refundCalls;
      const result = await cancelOrderByCustomer(
        customerId,
        order.orderNumber,
        "",
        razorpay,
      );
      expect(result.refunded).toBe(true);
      expect(result.refundAmount).toBe(400000);
      expect(refundCalls - before).toBe(2);
      const after = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(after.status).toBe("CANCELLED");
      // The "refund owed" note is gone once the refund is saved.
      expect(after.needsAttention).toBeNull();
    });

    it("two clicks on 'refund' for a return refund it once", async () => {
      const { order } = await makeOrder("DELIVERED", [
        { id: `pay_${tag}_r`, amountRupees: 2000 },
      ]);
      const item = await prisma.orderItem.findFirstOrThrow({
        where: { orderId: order.id },
      });
      const staff = await prisma.staffUser.findFirstOrThrow();
      const ret = await prisma.returnRequest.create({
        data: {
          orderId: order.id,
          orderItemId: item.id,
          quantity: 1,
          reason: "test",
          resolution: "REFUND",
          status: "RECEIVED",
          refundAmount: 1000,
        },
      });
      const before = refundCalls;
      const results = await Promise.allSettled([
        refundReturn(ret.id, { staffUserId: staff.id }, razorpay),
        refundReturn(ret.id, { staffUserId: staff.id }, razorpay),
      ]);
      expect(refundCalls - before).toBe(1);
      const refunds = await prisma.refund.count({
        where: { orderId: order.id },
      });
      expect(refunds).toBe(1);
      const oks = results.filter((x) => x.status === "fulfilled" && x.value.ok);
      expect(oks).toHaveLength(1);
    });

    it("two goodwill refunds at once never go beyond what was paid", async () => {
      const { order } = await makeOrder("CONFIRMED", [
        { id: `pay_${tag}_g`, amountRupees: 2000 },
      ]);
      const before = refundCalls;
      // Two refunds of Rs 1500 on a Rs 2000 payment: only one fits.
      const go = () =>
        refundOrderAmount(
          order.id,
          150000,
          "goodwill",
          { staffUserId: staffId },
          razorpay,
        );
      const results = await Promise.all([go(), go()]);
      expect(results.filter((x) => x.ok)).toHaveLength(1);
      expect(refundCalls - before).toBe(1);
      const payment = await prisma.payment.findFirstOrThrow({
        where: { orderId: order.id },
      });
      expect(payment.refundedAmount.toNumber()).toBe(1500);
    });

    it("never refunds more than was paid, in one go (ordinary case is safe)", async () => {
      const { order } = await makeOrder("CONFIRMED", [
        { id: `pay_${tag}_s`, amountRupees: 2000 },
      ]);
      const before = refundCalls;
      const r = await refundPayment({
        orderId: order.id,
        amountPaise: 250000,
        note: "too much",
        razorpay,
        staffUserId: null,
      });
      expect(r.ok).toBe(false);
      expect(refundCalls).toBe(before);
    });

    it("a payment link paid after the order was cancelled is kept and flagged", async () => {
      const { order } = await makeOrder("CANCELLED");
      await prisma.order.update({
        where: { id: order.id },
        data: { needsAttention: "Waiting for the customer to pay" },
      });
      await recordRepayment({
        orderId: order.id,
        paymentId: `pay_${tag}_late`,
        razorpayOrderId: null,
        amountPaise: 200000,
        method: "upi",
      });
      const after = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(after.status).toBe("CANCELLED");
      expect(after.needsAttention).toMatch(/the order is cancelled/);
    });

    it("a payment for the wrong amount never confirms, however often it's reported", async () => {
      const { order } = await makeOrder("PENDING");
      const input = {
        razorpayOrderId: order.razorpayOrderId!,
        paymentId: `pay_${tag}_mm`,
        amountPaise: 150000, // order total is 200000
        method: "upi",
        razorpay,
      };
      const first = await markOrderPaid(input);
      expect(first).toEqual({ ok: false, reason: "AMOUNT_MISMATCH" });
      const second = await markOrderPaid(input);
      expect(second).toEqual({ ok: false, reason: "AMOUNT_MISMATCH" });
      const row = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(row.status).toBe("PENDING");
      expect(row.needsAttention).toMatch(/different amount/);
    });

    it("a payment on a cancelled order is kept and flagged, never refunded (the 2026-12-10 fix holds)", async () => {
      const { order } = await makeOrder("CANCELLED");
      const before = refundCalls;
      const r = await markOrderPaid({
        razorpayOrderId: order.razorpayOrderId!,
        paymentId: `pay_${tag}_c`,
        amountPaise: 200000,
        method: "upi",
        razorpay,
      });
      expect(r).toMatchObject({ ok: true, status: "NEEDS_REVIEW" });
      expect(refundCalls).toBe(before);
      const row = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(row.status).toBe("CANCELLED");
      expect(row.needsAttention).toMatch(/Paid after the order was cancelled/);
    });

    it("a refund Razorpay later reports as failed is put back and flagged", async () => {
      const { order } = await makeOrder("CONFIRMED", [
        { id: `pay_${tag}_f`, amountRupees: 2000 },
      ]);
      const r = await refundPayment({
        orderId: order.id,
        amountPaise: 200000,
        note: "test",
        razorpay,
        staffUserId: null,
      });
      expect(r.ok).toBe(true);
      const refund = await prisma.refund.findFirstOrThrow({
        where: { orderId: order.id },
      });
      await markRefundStatus(refund.providerRefundId!, "FAILED");
      const payment = await prisma.payment.findFirstOrThrow({
        where: { orderId: order.id },
      });
      const row = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(
        (await prisma.refund.findUniqueOrThrow({ where: { id: refund.id } }))
          .status,
      ).toBe("FAILED");
      // Refundable again, and staff are told.
      expect(payment.refundedAmount.toNumber()).toBe(0);
      expect(payment.status).toBe("SUCCESS");
      expect(row.needsAttention).toMatch(/failed at Razorpay/);
    });

    it("the clean-up confirms an expired order that was paid, instead of cancelling it", async () => {
      const { order } = await makeOrder("PENDING");
      await prisma.order.update({
        where: { id: order.id },
        data: { reservationExpiresAt: new Date(Date.now() - 60_000) },
      });
      const payId = `pay_${tag}_found`;
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const target = String(url);
        const captured = {
          id: payId,
          order_id: order.razorpayOrderId,
          amount: 200000,
          currency: "INR",
          status: "captured",
          method: "upi",
        };
        if (target.endsWith(`/orders/${order.razorpayOrderId}/payments`))
          return Response.json({ items: [captured] });
        if (target.endsWith(`/payments/${payId}`))
          return Response.json(captured);
        throw new Error(`unexpected fetch ${target}`);
      });
      const result = await releaseExpiredOrdersDetailed(new Date(), razorpay);
      expect(result.confirmed).toContain(order.id);
      const row = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(row.status).toBe("CONFIRMED");
    });
  },
);
