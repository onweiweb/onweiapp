import { prisma } from "@onwei/database";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  autoIssueInvoice,
  issueCreditNote,
  issueInvoice,
  previewInvoicePdf,
  sweepInvoices,
} from "./issueInvoice";
import type { InvoiceSnapshot } from "./buildInvoice";

const sent = vi.hoisted(() => [] as { to: string; attachments: number }[]);
vi.mock("@onwei/emails", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@onwei/emails")>();
  return {
    ...actual,
    sendEmailSafely: async (to: string, email: { attachments?: unknown[] }) => {
      sent.push({ to, attachments: email.attachments?.length ?? 0 });
      return true;
    },
  };
});

// Dev database only. The settings row is put back and test rows removed;
// the dev invoice counter moves on (gaps in dev are fine).
describe.skipIf(!process.env.DATABASE_URL)(
  "invoices (integration)",
  { timeout: 600000 },
  () => {
    const tag = `inv${Date.now()}`;
    const ids = {
      order: "",
      customer: "",
      product: "",
      category: "",
      variant: "",
      refund: "",
    };
    let savedSettings: Awaited<
      ReturnType<typeof prisma.invoiceSetting.findUnique>
    > = null;

    beforeAll(async () => {
      savedSettings = await prisma.invoiceSetting.findUnique({
        where: { id: "singleton" },
      });
      await prisma.invoiceSetting.deleteMany({ where: { id: "singleton" } });
    });

    afterAll(async () => {
      await prisma.invoice.deleteMany({
        where: { orderId: ids.order, type: "CREDIT_NOTE" },
      });
      await prisma.invoice.deleteMany({ where: { orderId: ids.order } });
      await prisma.auditLog.deleteMany({
        where: {
          action: { startsWith: "invoice." },
          afterState: { path: ["orderNumber"], equals: `T${tag}` },
        },
      });
      await prisma.refund.deleteMany({ where: { orderId: ids.order } });
      await prisma.orderItem.deleteMany({ where: { orderId: ids.order } });
      await prisma.order.deleteMany({ where: { id: ids.order } });
      await prisma.address.deleteMany({ where: { customerId: ids.customer } });
      await prisma.customer.deleteMany({ where: { id: ids.customer } });
      await prisma.productVariant.deleteMany({ where: { id: ids.variant } });
      await prisma.product.deleteMany({ where: { id: ids.product } });
      await prisma.category.deleteMany({ where: { id: ids.category } });
      await prisma.invoiceSetting.deleteMany({ where: { id: "singleton" } });
      if (savedSettings)
        await prisma.invoiceSetting.create({ data: savedSettings });
    });

    it("waits without a GSTIN, then issues once, credits a refund, and the sweep catches up", async () => {
      const category = await prisma.category.create({
        data: { name: `T ${tag}`, slug: `t-${tag}` },
      });
      ids.category = category.id;
      // No HSN on the product: the invoice falls back to the default.
      const product = await prisma.product.create({
        data: {
          name: `T ${tag}`,
          slug: `t-${tag}`,
          categoryId: category.id,
          status: "ACTIVE",
          gstRate: 18,
        },
      });
      ids.product = product.id;
      const variant = await prisma.productVariant.create({
        data: {
          productId: product.id,
          sku: `T-${tag}`,
          attributes: {},
          price: 2699,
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
      const snapshot = {
        fullName: "Test Buyer",
        phone: "+910000000000",
        line1: "1 Test Road",
        line2: null,
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        country: "IN",
      };
      const address = await prisma.address.create({
        data: { customerId: customer.id, type: "SHIPPING", ...snapshot },
      });
      const order = await prisma.order.create({
        data: {
          orderNumber: `T${tag}`.slice(0, 30),
          customerId: customer.id,
          status: "DELIVERED",
          paymentMethod: "RAZORPAY",
          subtotal: 2999,
          discountTotal: 300,
          total: 2699,
          paidAt: new Date(),
          deliveredAt: new Date(),
          shippingAddressId: address.id,
          billingAddressId: address.id,
          shippingAddressSnapshot: snapshot,
          contactEmail: `${tag}@example.test`,
          items: {
            create: {
              productVariantId: variant.id,
              quantity: 1,
              unitPrice: 2999,
              discountAmount: 300,
              totalAmount: 2699,
              gstRate: 18,
              productName: `T ${tag}`,
            },
          },
        },
      });
      ids.order = order.id;

      // No settings yet: nothing is issued, nothing throws.
      expect(await autoIssueInvoice(order.id, "DELIVERED")).toBeNull();
      const blocked = await issueInvoice(order.id, null);
      expect(blocked.ok).toBe(false);

      // Preview works before set-up and saves nothing.
      const preview = await previewInvoicePdf(order.orderNumber);
      expect(preview.ok).toBe(true);
      expect(await prisma.invoice.count({ where: { orderId: order.id } })).toBe(
        0,
      );

      await prisma.invoiceSetting.create({
        data: {
          id: "singleton",
          enabled: true,
          gstin: "36ABCDE1234F1Z5",
          defaultHsn: "9506",
          startFrom: new Date(Date.now() - 60_000),
        },
      });

      // Two triggers at once: one invoice.
      const [a, b] = await Promise.all([
        autoIssueInvoice(order.id, "DELIVERED"),
        issueInvoice(order.id, null),
      ]);
      expect(a).not.toBeNull();
      expect(b.ok && b.invoiceId).toBe(a);
      const invoice = await prisma.invoice.findUniqueOrThrow({
        where: { invoiceOrderId: order.id },
      });
      expect(invoice.number).toMatch(/^ONW\/\d{4}\/\d{5}$/);
      expect(Number(invoice.igst)).toBe(411.71);
      expect(Number(invoice.total)).toBe(2699);
      expect(invoice.interState).toBe(true);
      const snap = invoice.snapshot as unknown as InvoiceSnapshot;
      expect(snap.lines[0]!.hsn).toBe("9506");
      expect(invoice.warnings.length).toBe(1);

      // A refund on the invoiced order: the sweep makes a credit note and
      // emails it, and retries the invoice email that hasn't gone yet.
      const refund = await prisma.refund.create({
        data: {
          orderId: order.id,
          amount: 1000,
          method: "RAZORPAY",
          status: "PROCESSED",
          processedAt: new Date(),
        },
      });
      ids.refund = refund.id;
      sent.length = 0;
      const swept = await sweepInvoices();
      expect(swept.creditNotes).toBeGreaterThanOrEqual(1);
      const note = await prisma.invoice.findUniqueOrThrow({
        where: { refundId: refund.id },
      });
      expect(note.type).toBe("CREDIT_NOTE");
      expect(note.creditForId).toBe(invoice.id);
      expect(Number(note.total)).toBe(1000);
      expect(
        sent.filter(
          (s) => s.to === `${tag}@example.test` && s.attachments === 1,
        ).length,
      ).toBe(2);

      // Running again changes nothing.
      const again = await issueCreditNote(refund.id, null);
      expect(again.ok && again.created).toBe(false);
    });
  },
);
