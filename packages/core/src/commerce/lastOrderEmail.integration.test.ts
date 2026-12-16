import { prisma } from "@onwei/database";
import { afterAll, describe, expect, it } from "vitest";
import { getQuickCheckout, lastOrderEmail } from "./account";

describe.skipIf(!process.env.DATABASE_URL)(
  "lastOrderEmail",
  { timeout: 120000 },
  () => {
    const tag = crypto.randomUUID().slice(0, 8);
    const customerIds: string[] = [];

    afterAll(async () => {
      await prisma.order.deleteMany({
        where: { customerId: { in: customerIds } },
      });
      await prisma.address.deleteMany({
        where: { customerId: { in: customerIds } },
      });
      await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
    });

    async function customerWithOrders(emails: (string | null)[]) {
      const customer = await prisma.customer.create({
        data: {
          phone:
            `+9190${tag.replace(/\D/g, "0").slice(0, 4)}${customerIds.length}0000`.slice(
              0,
              13,
            ),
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
        },
      });
      for (const [n, email] of emails.entries()) {
        await prisma.order.create({
          data: {
            orderNumber: `T${tag}L${customerIds.length}${n}`,
            customerId: customer.id,
            status: "CONFIRMED",
            paymentMethod: "COD",
            subtotal: 1000,
            total: 1000,
            contactEmail: email,
            shippingAddressId: address.id,
            billingAddressId: address.id,
            placedAt: new Date(Date.now() - (emails.length - n) * 60000),
          },
        });
      }
      return customer.id;
    }

    it("gives the email on the latest order that has one", async () => {
      const id = await customerWithOrders([
        "old@example.com",
        "new@example.com",
        null,
      ]);
      expect(await lastOrderEmail(id)).toBe("new@example.com");
    });

    it("pays from the bag with the saved address and the last order's email", async () => {
      const id = await customerWithOrders(["bag@example.com"]);
      const quick = await getQuickCheckout(id);
      expect(quick?.email).toBe("bag@example.com");
      expect(quick?.address).toMatchObject({
        fullName: "Test Buyer",
        postalCode: "400050",
      });
      expect(await getQuickCheckout("no-such-customer")).toBeNull();
    });

    it("gives null with no orders", async () => {
      const id = await customerWithOrders([]);
      expect(await lastOrderEmail(id)).toBeNull();
    });
  },
);
