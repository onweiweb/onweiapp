import { prisma } from "@onwei/database";
import { afterAll, describe, expect, it, vi } from "vitest";
import {
  reviewLinkToken,
  sendDueReviewRequests,
  submitOrderReview,
} from "./reviewRequest";

const sent = vi.hoisted(() => [] as string[]);
vi.mock("@onwei/emails", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@onwei/emails")>();
  return {
    ...actual,
    sendEmailSafely: async (to: string) => {
      sent.push(to);
      return true;
    },
  };
});

// Dev database only; test data removed afterwards.
describe.skipIf(!process.env.DATABASE_URL)(
  "review request (integration)",
  { timeout: 600000 },
  () => {
    const tag = `rr${Date.now()}`;
    const ids = {
      order: "",
      customer: "",
      product: "",
      category: "",
      variant: "",
    };

    afterAll(async () => {
      await prisma.review.deleteMany({ where: { productId: ids.product } });
      await prisma.orderItem.deleteMany({ where: { orderId: ids.order } });
      await prisma.order.deleteMany({ where: { id: ids.order } });
      await prisma.address.deleteMany({ where: { customerId: ids.customer } });
      await prisma.customer.deleteMany({ where: { id: ids.customer } });
      await prisma.productVariant.deleteMany({ where: { id: ids.variant } });
      await prisma.product.deleteMany({ where: { id: ids.product } });
      await prisma.category.deleteMany({ where: { id: ids.category } });
    });

    it("emails once, 5 days after delivery, and takes one review per product", async () => {
      const category = await prisma.category.create({
        data: { name: `T ${tag}`, slug: `t-${tag}` },
      });
      ids.category = category.id;
      const product = await prisma.product.create({
        data: {
          name: `T ${tag}`,
          slug: `t-${tag}`,
          categoryId: category.id,
          status: "ACTIVE",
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
      const customer = await prisma.customer.create({
        data: {
          email: `${tag}@example.test`,
          emailVerifiedAt: new Date(),
          name: "Test Buyer",
        },
      });
      ids.customer = customer.id;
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
          orderNumber: `T${tag}`.slice(0, 30),
          customerId: customer.id,
          status: "DELIVERED",
          paymentMethod: "COD",
          subtotal: 1000,
          total: 1000,
          shippingAddressId: address.id,
          billingAddressId: address.id,
          contactEmail: `${tag}@example.test`,
          deliveredAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
          items: {
            create: {
              productVariantId: variant.id,
              quantity: 1,
              unitPrice: 1000,
              totalAmount: 1000,
              productName: `T ${tag}`,
            },
          },
        },
      });
      ids.order = order.id;

      const before = sent.length;
      await sendDueReviewRequests("secret", "https://example.test");
      expect(sent.slice(before)).toContain(`${tag}@example.test`);
      const after = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(after.reviewRequestedAt).not.toBeNull();
      // Second run: not emailed again.
      const mid = sent.length;
      await sendDueReviewRequests("secret", "https://example.test");
      expect(sent.slice(mid)).not.toContain(`${tag}@example.test`);

      const token = reviewLinkToken(order.id, product.id, "secret");
      const review = {
        token,
        rating: 5,
        body: "Great grip and easy to carry.",
        name: "Test",
      };
      const consent = { version: "test" };
      expect(await submitOrderReview(review, "secret", consent)).toEqual({
        ok: true,
      });
      expect(await submitOrderReview(review, "secret", consent)).toEqual({
        ok: false,
        reason: "ALREADY_REVIEWED",
      });
      const saved = await prisma.review.findFirstOrThrow({
        where: { productId: product.id },
      });
      expect(saved.isVerifiedPurchase).toBe(true);
      expect(saved.isApproved).toBe(false);
      expect(
        await submitOrderReview(
          { ...review, token: `${token}x` },
          "secret",
          consent,
        ),
      ).toEqual({ ok: false, reason: "BAD_LINK" });
    });
  },
);
