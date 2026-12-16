/**
 * Issuing invoices and credit notes. Each one is a frozen snapshot of the
 * order (buildInvoice) saved with the next number of its yearly series, in one
 * transaction with its audit row. An order can only ever get one invoice (a
 * unique column), so a trigger that fires twice just returns the first one.
 *
 * Automatic issuing (delivery, payment, the daily sweep) never throws: a gap
 * in the details falls back and is listed on the invoice's warnings, and a
 * failure is logged and picked up by the next sweep. Checkout and delivery
 * are never held up by an invoice.
 */
import { prisma, Prisma, type OrderStatus } from "@onwei/database";
import { renderInvoiceEmail, sendEmailSafely } from "@onwei/emails";
import { writeAuditLog } from "../admin/auditLog";
import { toMinorUnits } from "../catalog/helpers";
import { orderEmailAddress } from "../commerce/orderContact";
import type { AddressSnapshot } from "../commerce/orders";
import { variantLabelOf } from "../commerce/variantLabel";
import { getSiteSetting } from "../settings/siteSetting";
import {
  buildCreditNote,
  buildInvoice,
  type InvoiceSnapshot,
  type InvoiceSource,
} from "./buildInvoice";
import { fiscalYearOf, formatInvoiceNumber } from "./invoiceNumber";
import { renderInvoicePdf } from "./invoicePdf";
import {
  getInvoiceSettings,
  invoiceBlocker,
  type InvoiceSettings,
} from "./invoiceSettings";

/** Orders that can be invoiced: paid or on their way, not cancelled. */
export const INVOICEABLE_STATUSES: OrderStatus[] = [
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "RETURN_REQUESTED",
  "RETURNED",
];

export type IssueResult =
  | { ok: true; invoiceId: string; number: string; created: boolean }
  | { ok: false; message: string };

const orderInclude = {
  customer: { select: { name: true, email: true, phone: true } },
  items: {
    orderBy: { id: "asc" },
    include: {
      productVariant: {
        select: {
          attributes: true,
          product: { select: { hsnCode: true, gstRate: true } },
        },
      },
    },
  },
} satisfies Prisma.OrderInclude;

type OrderForInvoice = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

async function sellerOf(settings: InvoiceSettings) {
  const site = await getSiteSetting().catch(() => null);
  return {
    name: settings.legalName ?? site?.companyName ?? "Onwei",
    address: settings.address ?? site?.registeredAddress ?? null,
    gstin: settings.gstin,
    cin: site?.companyCin ?? null,
    stateCode: settings.stateCode,
    email: site?.contactEmail ?? null,
  };
}

function sourceFor(
  order: OrderForInvoice,
  seller: InvoiceSource["seller"],
  settings: InvoiceSettings,
  meta: { number: string; issuedAt: Date },
): InvoiceSource {
  const address =
    order.shippingAddressSnapshot as unknown as Partial<AddressSnapshot> | null;
  const buyerName =
    address?.fullName?.trim() || order.customer?.name?.trim() || "Customer";
  return {
    type: "INVOICE",
    number: meta.number,
    issuedAt: meta.issuedAt,
    orderNumber: order.orderNumber,
    orderDate: order.placedAt,
    paymentMethod: order.paymentMethod,
    codAdvance: toMinorUnits(order.codAdvance),
    seller,
    buyer: {
      name: buyerName,
      addressLines: [
        address?.line1,
        address?.line2,
        [address?.city, address?.state, address?.postalCode]
          .filter(Boolean)
          .join(", "),
      ].filter((l): l is string => Boolean(l && l.trim())),
      phone:
        address?.phone || order.contactPhone || order.customer?.phone || null,
      email: order.contactEmail ?? order.customer?.email ?? null,
      state: address?.state ?? null,
    },
    lines: order.items.map((item) => {
      const label =
        item.variantLabel ||
        variantLabelOf(item.productVariant?.attributes ?? null);
      const product = item.productVariant?.product;
      return {
        description: [item.productName || item.sku || "Item", label]
          .filter(Boolean)
          .join(", "),
        sku: item.sku,
        quantity: item.quantity,
        unitPrice: toMinorUnits(item.unitPrice),
        discount: toMinorUnits(item.discountAmount),
        total: toMinorUnits(item.totalAmount),
        orderRate: item.gstRate === null ? null : Number(item.gstRate),
        productRate: product?.gstRate == null ? null : Number(product.gstRate),
        hsn: product?.hsnCode ?? null,
        free: item.isFree,
        freeReason: item.freeReason,
      };
    }),
    shippingFee: toMinorUnits(order.shippingTotal),
    codFee: toMinorUnits(order.codFee),
    orderTotal: toMinorUnits(order.total),
    defaultRate: settings.defaultGstRate,
    defaultHsn: settings.defaultHsn,
    footerNote: settings.footerNote,
    signatory: settings.signatory,
  };
}

async function nextNumber(
  tx: Prisma.TransactionClient,
  type: "INVOICE" | "CREDIT_NOTE",
  prefix: string,
  issuedAt: Date,
) {
  const fiscalYear = fiscalYearOf(issuedAt);
  // Upsert is one INSERT ... ON CONFLICT: the row lock holds until commit, so
  // two invoices at the same moment get different numbers.
  const counter = await tx.invoiceCounter.upsert({
    where: { id: `${type}:${fiscalYear}` },
    create: { id: `${type}:${fiscalYear}`, lastNumber: 1 },
    update: { lastNumber: { increment: 1 } },
  });
  return {
    fiscalYear,
    sequence: counter.lastNumber,
    number: formatInvoiceNumber(prefix, fiscalYear, counter.lastNumber),
  };
}

const decimal = (rupees: number) => new Prisma.Decimal(rupees.toFixed(2));

function columnsOf(snapshot: InvoiceSnapshot) {
  return {
    buyerName: snapshot.buyer.name,
    buyerState: snapshot.buyer.state,
    interState: snapshot.interState,
    taxableValue: decimal(snapshot.totals.taxable),
    cgst: decimal(snapshot.totals.cgst),
    sgst: decimal(snapshot.totals.sgst),
    igst: decimal(snapshot.totals.igst),
    total: decimal(snapshot.totals.total),
    snapshot: snapshot as unknown as Prisma.InputJsonValue,
    warnings: snapshot.warnings,
  };
}

const isUniqueClash = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

/**
 * Issues the invoice for an order (or returns the one it already has).
 * `staffUserId` null means the system did it (delivery, payment, sweep).
 */
export async function issueInvoice(
  orderId: string,
  staffUserId: string | null,
): Promise<IssueResult> {
  const existing = await prisma.invoice.findUnique({
    where: { invoiceOrderId: orderId },
    select: { id: true, number: true },
  });
  if (existing)
    return {
      ok: true,
      invoiceId: existing.id,
      number: existing.number,
      created: false,
    };

  const settings = await getInvoiceSettings();
  const blocker = invoiceBlocker(settings);
  if (blocker) return { ok: false, message: blocker };

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: orderInclude,
  });
  if (!order || order.deletedAt)
    return { ok: false, message: "Couldn't find that order." };
  if (!INVOICEABLE_STATUSES.includes(order.status))
    return {
      ok: false,
      message:
        "Only confirmed orders get an invoice. This one is unpaid, cancelled or refunded.",
    };
  const seller = await sellerOf(settings);

  try {
    return await prisma.$transaction(async (tx) => {
      const issuedAt = new Date();
      const { fiscalYear, sequence, number } = await nextNumber(
        tx,
        "INVOICE",
        settings.prefix,
        issuedAt,
      );
      const snapshot = buildInvoice(
        sourceFor(order, seller, settings, { number, issuedAt }),
      );
      const invoice = await tx.invoice.create({
        data: {
          type: "INVOICE",
          number,
          fiscalYear,
          sequence,
          orderId,
          invoiceOrderId: orderId,
          issuedAt,
          createdByStaffId: staffUserId,
          ...columnsOf(snapshot),
        },
        select: { id: true, number: true },
      });
      await writeAuditLog(
        {
          staffUserId,
          action: "invoice.issue",
          entityType: "Invoice",
          entityId: invoice.id,
          afterState: {
            number,
            orderNumber: order.orderNumber,
            total: snapshot.totals.total,
          },
        },
        tx,
      );
      return {
        ok: true as const,
        invoiceId: invoice.id,
        number: invoice.number,
        created: true,
      };
    });
  } catch (error) {
    // Someone else issued it a moment ago: use theirs.
    if (isUniqueClash(error)) {
      const raced = await prisma.invoice.findUnique({
        where: { invoiceOrderId: orderId },
        select: { id: true, number: true },
      });
      if (raced)
        return {
          ok: true,
          invoiceId: raced.id,
          number: raced.number,
          created: false,
        };
    }
    throw error;
  }
}

/** Whether the shop's trigger says this order should be invoiced by now. */
function dueUnder(
  settings: InvoiceSettings,
  order: {
    paymentMethod: "RAZORPAY" | "COD";
    paidAt: Date | null;
    deliveredAt: Date | null;
  },
): boolean {
  const moment =
    settings.trigger === "DELIVERED"
      ? order.deliveredAt
      : settings.trigger === "PAID"
        ? order.paymentMethod === "COD"
          ? order.deliveredAt
          : order.paidAt
        : null;
  if (!moment) return false;
  return !settings.startFrom || moment >= settings.startFrom;
}

/**
 * Called when an order is delivered or paid. Issues the invoice if invoices
 * are on and the trigger matches. Never throws. Returns the invoice id.
 */
export async function autoIssueInvoice(
  orderId: string,
  event: "DELIVERED" | "PAID",
): Promise<string | null> {
  try {
    const settings = await getInvoiceSettings();
    if (!settings.enabled || invoiceBlocker(settings)) return null;
    if (settings.trigger === "MANUAL") return null;
    if (settings.trigger === "DELIVERED" && event !== "DELIVERED") return null;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { paymentMethod: true, paidAt: true, deliveredAt: true },
    });
    if (!order || !dueUnder(settings, order)) return null;
    const result = await issueInvoice(orderId, null);
    if (!result.ok) return null;
    return result.invoiceId;
  } catch (error) {
    console.error("[invoice] automatic invoice failed", orderId, error);
    return null;
  }
}

/**
 * For the "delivered" email: issues the invoice if due and returns it as an
 * attachment, so the customer gets one email, not two. Null when there's
 * nothing to attach (invoices off, not due, already emailed, or a failure).
 */
export async function deliveredInvoiceAttachment(orderId: string) {
  const invoiceId = await autoIssueInvoice(orderId, "DELIVERED");
  if (!invoiceId) return null;
  try {
    const [settings, invoice] = await Promise.all([
      getInvoiceSettings(),
      prisma.invoice.findUnique({
        where: { id: invoiceId },
        select: { emailedAt: true },
      }),
    ]);
    if (!settings.emailInvoice || invoice?.emailedAt) return null;
    const attachment = await invoiceAttachment(invoiceId);
    return attachment ? { invoiceId, attachment } : null;
  } catch (error) {
    console.error("[invoice] attachment failed", orderId, error);
    return null;
  }
}

/**
 * For moments with no email of their own (payment confirmed, staff marking an
 * order delivered by hand): issues the invoice if due and emails it on its
 * own. Never throws.
 */
export async function autoIssueAndEmailInvoice(
  orderId: string,
  event: "DELIVERED" | "PAID",
): Promise<void> {
  const invoiceId = await autoIssueInvoice(orderId, event);
  if (!invoiceId) return;
  try {
    const [settings, invoice] = await Promise.all([
      getInvoiceSettings(),
      prisma.invoice.findUnique({
        where: { id: invoiceId },
        select: { emailedAt: true },
      }),
    ]);
    if (settings.emailInvoice && !invoice?.emailedAt)
      await sendInvoiceEmail(invoiceId);
  } catch (error) {
    console.error("[invoice] email after issue failed", orderId, error);
  }
}

/** The credit note for one processed refund on an invoiced order. */
export async function issueCreditNote(
  refundId: string,
  staffUserId: string | null,
): Promise<IssueResult> {
  const existing = await prisma.invoice.findUnique({
    where: { refundId },
    select: { id: true, number: true },
  });
  if (existing)
    return {
      ok: true,
      invoiceId: existing.id,
      number: existing.number,
      created: false,
    };
  const refund = await prisma.refund.findUnique({
    where: { id: refundId },
    select: { id: true, orderId: true, amount: true, status: true, note: true },
  });
  if (!refund || refund.status !== "PROCESSED")
    return {
      ok: false,
      message: "Credit notes are only for refunds that went through.",
    };
  const invoice = await prisma.invoice.findUnique({
    where: { invoiceOrderId: refund.orderId },
  });
  if (!invoice)
    return {
      ok: false,
      message: "This order has no invoice, so no credit note is needed.",
    };
  const settings = await getInvoiceSettings();
  const parent = invoice.snapshot as unknown as InvoiceSnapshot;

  try {
    return await prisma.$transaction(async (tx) => {
      const issuedAt = new Date();
      const { fiscalYear, sequence, number } = await nextNumber(
        tx,
        "CREDIT_NOTE",
        settings.creditPrefix,
        issuedAt,
      );
      const snapshot = buildCreditNote(parent, {
        number,
        issuedAt,
        refund: toMinorUnits(refund.amount),
        reason: refund.note,
      });
      const note = await tx.invoice.create({
        data: {
          type: "CREDIT_NOTE",
          number,
          fiscalYear,
          sequence,
          orderId: refund.orderId,
          refundId,
          creditForId: invoice.id,
          issuedAt,
          createdByStaffId: staffUserId,
          ...columnsOf(snapshot),
        },
        select: { id: true, number: true },
      });
      await writeAuditLog(
        {
          staffUserId,
          action: "invoice.creditNote",
          entityType: "Invoice",
          entityId: note.id,
          afterState: {
            number,
            invoice: invoice.number,
            total: snapshot.totals.total,
          },
        },
        tx,
      );
      return {
        ok: true as const,
        invoiceId: note.id,
        number: note.number,
        created: true,
      };
    });
  } catch (error) {
    if (isUniqueClash(error)) {
      const raced = await prisma.invoice.findUnique({
        where: { refundId },
        select: { id: true, number: true },
      });
      if (raced)
        return {
          ok: true,
          invoiceId: raced.id,
          number: raced.number,
          created: false,
        };
    }
    throw error;
  }
}

/** The PDF for a saved invoice or credit note. */
export async function invoicePdf(
  invoiceId: string,
): Promise<{ filename: string; pdf: Uint8Array } | null> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { number: true, type: true, snapshot: true },
  });
  if (!invoice) return null;
  const pdf = await renderInvoicePdf(
    invoice.snapshot as unknown as InvoiceSnapshot,
  );
  return { filename: invoiceFilename(invoice.number, invoice.type), pdf };
}

export function invoiceFilename(
  number: string,
  type: "INVOICE" | "CREDIT_NOTE",
) {
  return `${type === "CREDIT_NOTE" ? "Onwei-credit-note" : "Onwei-invoice"}-${number.replace(/[^A-Za-z0-9]+/g, "-")}.pdf`;
}

/** A customer's own invoice, by order number. Null when it isn't theirs or doesn't exist. */
export async function customerInvoicePdf(
  customerId: string,
  orderNumber: string,
) {
  const invoice = await prisma.invoice.findFirst({
    where: {
      type: "INVOICE",
      order: { orderNumber, customerId, deletedAt: null },
    },
    select: { id: true },
  });
  return invoice ? invoicePdf(invoice.id) : null;
}

/** Whether the customer's order has an invoice to download. */
export async function customerHasInvoice(
  customerId: string,
  orderNumber: string,
): Promise<boolean> {
  const count = await prisma.invoice.count({
    where: { type: "INVOICE", order: { orderNumber, customerId } },
  });
  return count > 0;
}

/** The invoice as a Resend attachment (base64). Null when it can't be drawn. */
export async function invoiceAttachment(invoiceId: string) {
  try {
    const file = await invoicePdf(invoiceId);
    if (!file) return null;
    return {
      filename: file.filename,
      content: Buffer.from(file.pdf).toString("base64"),
    };
  } catch (error) {
    console.error("[invoice] PDF failed", invoiceId, error);
    return null;
  }
}

export async function markInvoiceEmailed(invoiceId: string) {
  await prisma.invoice.update({
    where: { id: invoiceId },
    data: { emailedAt: new Date() },
  });
}

/**
 * Emails an invoice or credit note to the customer with the PDF attached.
 * Returns false when there's no address or the send failed (the sweep tries
 * again). Never throws.
 */
export async function sendInvoiceEmail(invoiceId: string): Promise<boolean> {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      select: {
        id: true,
        number: true,
        type: true,
        orderId: true,
        total: true,
        order: { select: { orderNumber: true } },
      },
    });
    if (!invoice) return false;
    const contact = await orderEmailAddress(invoice.orderId);
    if (!contact?.email) return false;
    const attachment = await invoiceAttachment(invoice.id);
    if (!attachment) return false;
    const sent = await sendEmailSafely(contact.email, {
      ...renderInvoiceEmail({
        name: contact.name,
        orderNumber: invoice.order.orderNumber,
        number: invoice.number,
        creditNote: invoice.type === "CREDIT_NOTE",
        total: Number(invoice.total),
        siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? process.env.WEB_APP_URL,
      }),
      attachments: [attachment],
    });
    if (sent) await markInvoiceEmailed(invoice.id);
    return sent;
  } catch (error) {
    console.error("[invoice] email failed", invoiceId, error);
    return false;
  }
}

/** Invoices and credit notes for one order, newest last (admin order page). */
export async function listOrderInvoices(orderId: string) {
  return prisma.invoice.findMany({
    where: { orderId },
    orderBy: { issuedAt: "asc" },
    select: {
      id: true,
      type: true,
      number: true,
      issuedAt: true,
      total: true,
      emailedAt: true,
      warnings: true,
    },
  });
}

const SWEEP_LIMIT = 40;
const EMAIL_RETRY_DAYS = 3;

/**
 * Daily safety net: issues invoices that should exist (a trigger that failed,
 * or invoices switched on after orders were delivered from the start date),
 * credit notes for refunds on invoiced orders, and retries invoice emails
 * that didn't go. Small batches so one run stays well inside the time limit.
 */
export async function sweepInvoices(): Promise<{
  invoices: number;
  creditNotes: number;
  emailed: number;
}> {
  const result = { invoices: 0, creditNotes: 0, emailed: 0 };
  const settings = await getInvoiceSettings();
  if (!settings.enabled || invoiceBlocker(settings)) return result;

  if (settings.trigger !== "MANUAL") {
    const since = settings.startFrom ?? new Date(0);
    const due = await prisma.order.findMany({
      where: {
        deletedAt: null,
        status: { in: INVOICEABLE_STATUSES },
        invoices: { none: { type: "INVOICE" } },
        OR:
          settings.trigger === "DELIVERED"
            ? [{ deliveredAt: { gte: since } }]
            : [
                { paymentMethod: "RAZORPAY", paidAt: { gte: since } },
                { paymentMethod: "COD", deliveredAt: { gte: since } },
              ],
      },
      orderBy: { placedAt: "asc" },
      take: SWEEP_LIMIT,
      select: { id: true },
    });
    for (const order of due) {
      try {
        const issued = await issueInvoice(order.id, null);
        if (issued.ok && issued.created) {
          result.invoices += 1;
          if (
            settings.emailInvoice &&
            (await sendInvoiceEmail(issued.invoiceId))
          )
            result.emailed += 1;
        }
      } catch (error) {
        console.error("[invoice] sweep could not invoice", order.id, error);
      }
    }
  }

  const refunds = await prisma.refund.findMany({
    where: {
      status: "PROCESSED",
      creditNote: null,
      order: { invoices: { some: { type: "INVOICE" } } },
    },
    orderBy: { createdAt: "asc" },
    take: SWEEP_LIMIT,
    select: { id: true },
  });
  for (const refund of refunds) {
    try {
      const note = await issueCreditNote(refund.id, null);
      if (note.ok && note.created) {
        result.creditNotes += 1;
        if (settings.emailInvoice && (await sendInvoiceEmail(note.invoiceId)))
          result.emailed += 1;
      }
    } catch (error) {
      console.error(
        "[invoice] sweep could not make a credit note",
        refund.id,
        error,
      );
    }
  }

  if (settings.emailInvoice) {
    const unsent = await prisma.invoice.findMany({
      where: {
        emailedAt: null,
        issuedAt: { gte: new Date(Date.now() - EMAIL_RETRY_DAYS * 86_400_000) },
      },
      take: SWEEP_LIMIT,
      select: { id: true },
    });
    for (const invoice of unsent)
      if (await sendInvoiceEmail(invoice.id)) result.emailed += 1;
  }
  return result;
}

/**
 * A preview PDF using today's settings, saved nowhere and using no number:
 * a real order's numbers when an order number is given, else a sample order.
 */
export async function previewInvoicePdf(
  orderNumber?: string | null,
): Promise<
  | { ok: true; pdf: Uint8Array; snapshot: InvoiceSnapshot }
  | { ok: false; message: string }
> {
  const settings = await getInvoiceSettings();
  const seller = await sellerOf(settings);
  const meta = { number: `${settings.prefix}/PREVIEW`, issuedAt: new Date() };
  let source: InvoiceSource;
  if (orderNumber) {
    const order = await prisma.order.findFirst({
      where: {
        orderNumber: { equals: orderNumber.trim(), mode: "insensitive" },
      },
      include: orderInclude,
    });
    if (!order) return { ok: false, message: `No order ${orderNumber}.` };
    source = sourceFor(order, seller, settings, meta);
  } else {
    source = sampleSource(seller, settings, meta);
  }
  const snapshot = buildInvoice(source);
  snapshot.title = `${snapshot.title} (preview, not issued)`;
  return { ok: true, pdf: await renderInvoicePdf(snapshot), snapshot };
}

function sampleSource(
  seller: InvoiceSource["seller"],
  settings: InvoiceSettings,
  meta: { number: string; issuedAt: Date },
): InvoiceSource {
  return {
    type: "INVOICE",
    number: meta.number,
    issuedAt: meta.issuedAt,
    orderNumber: "ONW0000",
    orderDate: meta.issuedAt,
    paymentMethod: "COD",
    seller,
    buyer: {
      name: "Sample Customer",
      addressLines: ["12 Sample Street", "Bengaluru, Karnataka, 560001"],
      phone: "+91 90000 00000",
      email: "customer@example.com",
      state: "Karnataka",
    },
    lines: [
      {
        description: "Sample Pilates mat, 6mm",
        quantity: 1,
        unitPrice: 299_900,
        discount: 30_000,
        total: 269_900,
        orderRate: 18,
        productRate: 18,
        hsn: settings.defaultHsn,
        free: false,
      },
      {
        description: "Sample pickleball paddle",
        quantity: 1,
        unitPrice: 499_900,
        discount: 0,
        total: 499_900,
        orderRate: 5,
        productRate: 5,
        hsn: settings.defaultHsn,
        free: false,
      },
      {
        description: "Mystery box",
        quantity: 1,
        unitPrice: 0,
        discount: 0,
        total: 0,
        orderRate: null,
        productRate: null,
        hsn: null,
        free: true,
        freeReason: "Lap 1 gift",
      },
    ],
    shippingFee: 9_900,
    codFee: 4_900,
    orderTotal: 269_900 + 499_900 + 9_900 + 4_900,
    defaultRate: settings.defaultGstRate,
    defaultHsn: settings.defaultHsn,
    footerNote: settings.footerNote,
    signatory: settings.signatory,
  };
}
