import { prisma } from "@onwei/database";
import { afterAll, describe, expect, it } from "vitest";
import {
  ORDER_SOURCE_GROUPS,
  orderSourceGroup,
  orderSourceWhere,
  type OrderSourceFields,
} from "./orderSource";

// The admin Orders source filter must pick exactly the orders the list labels
// put in each group, including orders with nothing saved. Test rows only.
describe.skipIf(!process.env.DATABASE_URL)(
  "order source filter (integration)",
  { timeout: 300000 },
  () => {
    const tag = crypto.randomUUID().slice(0, 8);
    let customerId = "";
    const orderIds: string[] = [];
    const cases: Partial<OrderSourceFields>[] = [
      {},
      { referrerHost: "www.onwei.in" },
      { utmSource: "ig", utmMedium: "paid" },
      { utmSource: "Instagram" },
      { referrerHost: "l.instagram.com" },
      { utmSource: "fb" },
      { referrerHost: "m.facebook.com" },
      { referrerHost: "www.google.com" },
      { utmSource: "whatsapp", referrerHost: "google.com" },
      { utmSource: "newsletter" },
      { referrerHost: "bing.com" },
      { utmSource: "", referrerHost: "wa.me" },
    ];

    afterAll(async () => {
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      await prisma.address.deleteMany({ where: { customerId } });
      await prisma.customer.deleteMany({ where: { id: customerId } });
    });

    it("matches the labels for every group", async () => {
      const customer = await prisma.customer.create({
        data: { email: `src-${tag}@example.test` },
      });
      customerId = customer.id;
      const address = await prisma.address.create({
        data: {
          customerId,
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
      const expected = new Map<string, string>();
      for (const [n, fields] of cases.entries()) {
        const order = await prisma.order.create({
          data: {
            orderNumber: `S${tag}${n}`,
            customerId,
            status: "CONFIRMED",
            paymentMethod: "COD",
            subtotal: 1000,
            total: 1000,
            shippingAddressId: address.id,
            billingAddressId: address.id,
            utmSource: fields.utmSource ?? null,
            utmMedium: fields.utmMedium ?? null,
            referrerHost: fields.referrerHost ?? null,
          },
        });
        orderIds.push(order.id);
        expected.set(
          order.id,
          orderSourceGroup({
            utmSource: fields.utmSource ?? null,
            utmMedium: fields.utmMedium ?? null,
            utmCampaign: null,
            utmContent: null,
            referrerHost: fields.referrerHost ?? null,
            landingPage: null,
          }),
        );
      }
      for (const group of ORDER_SOURCE_GROUPS) {
        const rows = await prisma.order.findMany({
          where: { AND: [{ id: { in: orderIds } }, orderSourceWhere(group)] },
          select: { id: true },
        });
        const want = orderIds.filter((id) => expected.get(id) === group);
        expect({ group, ids: rows.map((r) => r.id).sort() }).toEqual({
          group,
          ids: want.sort(),
        });
      }
    });
  },
);
