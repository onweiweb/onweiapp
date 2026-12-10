import { prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cancelOrderByCustomer, OrderActionError } from "./adminOrders";
import { amountOwed, recordRepayment } from "./repayment";

// A customer cancels their own order before it ships (owner, 2026-12-10).
// Cash on delivery orders, so nothing reaches Razorpay; no courier booking,
// so nothing reaches iThink. Test data only, removed afterwards.
describe.skipIf(!process.env.DATABASE_URL)(
  "customer cancel (integration)",
  { timeout: 300000 },
  () => {
    const tag = `cc${Date.now()}`;
    const ids = {
      customers: [] as string[],
      orders: [] as string[],
      category: "",
      product: "",
      variant: "",
      warehouse: "",
    };

    beforeAll(async () => {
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
          quantityOnHand: 5,
        },
      });
    });

    afterAll(async () => {
      await prisma.payment.deleteMany({
        where: { orderId: { in: ids.orders } },
      });
      await prisma.orderStatusHistory.deleteMany({
        where: { orderId: { in: ids.orders } },
      });
      await prisma.orderItem.deleteMany({
        where: { orderId: { in: ids.orders } },
      });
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

    async function makeOrder(status: "CONFIRMED" | "SHIPPED") {
      const n = ids.orders.length;
      const customer = await prisma.customer.create({
        data: {
          email: `${tag}-${n}@example.test`,
          emailVerifiedAt: new Date(),
        },
      });
      ids.customers.push(customer.id);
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
        },
      });
      const order = await prisma.order.create({
        data: {
          orderNumber: `T${tag}${n}`.slice(0, 30),
          customerId: customer.id,
          status,
          paymentMethod: "COD",
          subtotal: 2000,
          total: 2000,
          shippingAddressId: address.id,
          billingAddressId: address.id,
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
      return { customerId: customer.id, order };
    }

    it("cancels before shipping and puts the stock back", async () => {
      const { customerId, order } = await makeOrder("CONFIRMED");
      const result = await cancelOrderByCustomer(
        customerId,
        order.orderNumber,
        "Changed my mind",
        null,
      );
      expect(result.refunded).toBe(false);
      const after = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(after.status).toBe("CANCELLED");
      const stock = await prisma.inventory.findFirstOrThrow({
        where: { productVariantId: ids.variant },
      });
      expect(stock.quantityOnHand).toBe(7);
      // A second press changes nothing.
      await expect(
        cancelOrderByCustomer(customerId, order.orderNumber, "", null),
      ).rejects.toBeInstanceOf(OrderActionError);
    });

    it("records a pay-again payment once and nothing is owed after", async () => {
      const { order } = await makeOrder("CONFIRMED");
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentMethod: "RAZORPAY" },
      });
      expect(await amountOwed(order.id)).toBe(200000);
      const report = () =>
        recordRepayment({
          orderId: order.id,
          paymentId: `pay_${tag}_repay`,
          razorpayOrderId: null,
          amountPaise: 200000,
          method: "upi",
        });
      await Promise.all([report(), report()]);
      expect(await prisma.payment.count({ where: { orderId: order.id } })).toBe(
        1,
      );
      expect(await amountOwed(order.id)).toBe(0);
    });

    it("refuses a shipped order and someone else's order", async () => {
      const shipped = await makeOrder("SHIPPED");
      await expect(
        cancelOrderByCustomer(
          shipped.customerId,
          shipped.order.orderNumber,
          "",
          null,
        ),
      ).rejects.toThrow(/already shipped/);
      const other = await makeOrder("CONFIRMED");
      await expect(
        cancelOrderByCustomer(
          shipped.customerId,
          other.order.orderNumber,
          "",
          null,
        ),
      ).rejects.toThrow(/couldn't find/);
    });
  },
);
