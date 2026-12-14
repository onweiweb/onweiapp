/**
 * What the admin Invoices page reads and writes: the filtered list, the CSV
 * exports for the accountant (one row per invoice, and the HSN summary for
 * GSTR-1), orders still waiting for an invoice, and the HSN and GST rate of
 * every product in one table.
 */
import { prisma, Prisma, type InvoiceType } from "@onwei/database";
import { writeAuditLog } from "../admin/auditLog";
import { istDayRange } from "../admin/listFilters";
import type { AuditActor } from "../admin/types";
import type { InvoiceSnapshot } from "./buildInvoice";
import { getInvoiceSettings } from "./invoiceSettings";
import { INVOICEABLE_STATUSES } from "./issueInvoice";

export interface InvoiceFilters {
  type: InvoiceType;
  search?: string;
  /** "same" (CGST + SGST) or "other" (IGST). */
  supply?: "same" | "other";
  warnings?: "yes";
  from?: string;
  to?: string;
}

function whereOf(filters: InvoiceFilters): Prisma.InvoiceWhereInput {
  const issuedAt = istDayRange(filters.from, filters.to);
  return {
    type: filters.type,
    ...(issuedAt ? { issuedAt } : {}),
    ...(filters.supply ? { interState: filters.supply === "other" } : {}),
    ...(filters.warnings === "yes"
      ? { NOT: { warnings: { isEmpty: true } } }
      : {}),
    ...(filters.search
      ? {
          OR: [
            { number: { contains: filters.search, mode: "insensitive" } },
            { buyerName: { contains: filters.search, mode: "insensitive" } },
            {
              order: {
                orderNumber: { contains: filters.search, mode: "insensitive" },
              },
            },
          ],
        }
      : {}),
  };
}

export async function listInvoices(
  filters: InvoiceFilters,
  window: { skip: number; take: number },
) {
  return prisma.invoice.findMany({
    where: whereOf(filters),
    orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
    ...window,
    select: {
      id: true,
      type: true,
      number: true,
      issuedAt: true,
      buyerName: true,
      buyerState: true,
      interState: true,
      taxableValue: true,
      cgst: true,
      sgst: true,
      igst: true,
      total: true,
      emailedAt: true,
      warnings: true,
      orderId: true,
      order: { select: { orderNumber: true } },
      creditFor: { select: { number: true } },
    },
  });
}

/** Totals of everything matching the filters (the stat cards). */
export async function invoiceTotals(filters: InvoiceFilters) {
  const sum = await prisma.invoice.aggregate({
    where: whereOf(filters),
    _count: true,
    _sum: {
      taxableValue: true,
      cgst: true,
      sgst: true,
      igst: true,
      total: true,
    },
  });
  const n = (d: Prisma.Decimal | null) => (d ? Number(d) : 0);
  return {
    count: sum._count,
    taxable: n(sum._sum.taxableValue),
    gst: n(sum._sum.cgst) + n(sum._sum.sgst) + n(sum._sum.igst),
    total: n(sum._sum.total),
  };
}

const csvCell = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? "" : String(value);
  // A leading = + - @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const csvLine = (cells: (string | number | null | undefined)[]) =>
  cells.map(csvCell).join(",");

const EXPORT_LIMIT = 20_000;
const istDate = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);

/** One row per invoice (or credit note) matching the filters. */
export async function exportInvoicesCsv(
  filters: InvoiceFilters,
): Promise<string> {
  const rows = await prisma.invoice.findMany({
    where: whereOf(filters),
    orderBy: [{ issuedAt: "asc" }, { sequence: "asc" }],
    take: EXPORT_LIMIT,
    select: {
      number: true,
      type: true,
      issuedAt: true,
      buyerName: true,
      buyerState: true,
      interState: true,
      taxableValue: true,
      cgst: true,
      sgst: true,
      igst: true,
      total: true,
      snapshot: true,
      order: { select: { orderNumber: true } },
      creditFor: { select: { number: true } },
    },
  });
  const lines = [
    csvLine([
      "Number",
      "Type",
      "Date",
      "Order",
      "Against invoice",
      "Customer",
      "Place of supply",
      "Supply",
      "Taxable value",
      "CGST",
      "SGST",
      "IGST",
      "Total",
    ]),
  ];
  for (const r of rows) {
    const snap = r.snapshot as unknown as InvoiceSnapshot;
    lines.push(
      csvLine([
        r.number,
        r.type === "CREDIT_NOTE" ? "Credit note" : "Invoice",
        istDate(r.issuedAt),
        r.order.orderNumber,
        r.creditFor?.number ?? "",
        r.buyerName,
        snap?.placeOfSupply ?? r.buyerState ?? "",
        r.interState ? "Other state (IGST)" : "Same state (CGST + SGST)",
        Number(r.taxableValue).toFixed(2),
        Number(r.cgst).toFixed(2),
        Number(r.sgst).toFixed(2),
        Number(r.igst).toFixed(2),
        Number(r.total).toFixed(2),
      ]),
    );
  }
  return lines.join("\n");
}

/** HSN summary (GSTR-1 table 12): one row per HSN code and rate. */
export async function exportHsnSummaryCsv(
  filters: InvoiceFilters,
): Promise<string> {
  const rows = await prisma.invoice.findMany({
    where: whereOf(filters),
    take: EXPORT_LIMIT,
    select: { snapshot: true },
  });
  const groups = new Map<
    string,
    {
      hsn: string;
      rate: number;
      qty: number;
      taxable: number;
      cgst: number;
      sgst: number;
      igst: number;
      total: number;
    }
  >();
  for (const r of rows) {
    const snap = r.snapshot as unknown as InvoiceSnapshot;
    for (const s of snap?.summary ?? []) {
      const key = `${s.hsn ?? ""}|${s.rate}`;
      const g = groups.get(key) ?? {
        hsn: s.hsn ?? "",
        rate: s.rate,
        qty: 0,
        taxable: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        total: 0,
      };
      g.qty += s.quantity;
      g.taxable += Math.round(s.taxable * 100);
      g.cgst += Math.round(s.cgst * 100);
      g.sgst += Math.round(s.sgst * 100);
      g.igst += Math.round(s.igst * 100);
      g.total += Math.round(s.total * 100);
      groups.set(key, g);
    }
  }
  const r2 = (p: number) => (p / 100).toFixed(2);
  return [
    csvLine([
      "HSN",
      "GST rate %",
      "Quantity",
      "Taxable value",
      "CGST",
      "SGST",
      "IGST",
      "Total value",
    ]),
    ...[...groups.values()]
      .sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate)
      .map((g) =>
        csvLine([
          g.hsn || "(none)",
          g.rate,
          g.qty,
          r2(g.taxable),
          r2(g.cgst),
          r2(g.sgst),
          r2(g.igst),
          r2(g.total),
        ]),
      ),
  ].join("\n");
}

/**
 * Orders that have reached the shop's trigger but have no invoice yet (when
 * invoices are off or the GSTIN is missing, these are what will be issued
 * once it's sorted). Manual mode lists delivered orders.
 */
export async function listOrdersWaitingForInvoice(limit = 50) {
  const settings = await getInvoiceSettings();
  const since = settings.startFrom ?? undefined;
  const when =
    settings.trigger === "PAID"
      ? [
          {
            paymentMethod: "RAZORPAY" as const,
            paidAt: since ? { gte: since } : { not: null },
          },
          {
            paymentMethod: "COD" as const,
            deliveredAt: since ? { gte: since } : { not: null },
          },
        ]
      : [{ deliveredAt: since ? { gte: since } : { not: null } }];
  const where: Prisma.OrderWhereInput = {
    deletedAt: null,
    status: { in: INVOICEABLE_STATUSES },
    invoices: { none: { type: "INVOICE" } },
    OR: when,
  };
  const [rows, count] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { placedAt: "asc" },
      take: limit,
      select: {
        id: true,
        orderNumber: true,
        placedAt: true,
        deliveredAt: true,
        total: true,
        status: true,
      },
    }),
    prisma.order.count({ where }),
  ]);
  return { rows, count };
}

/** Every product (not deleted) with its HSN code and GST rate. */
export async function listProductTaxRows() {
  const products = await prisma.product.findMany({
    where: { deletedAt: null },
    orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      giftOnly: true,
      status: true,
      hsnCode: true,
      gstRate: true,
      category: { select: { name: true } },
    },
  });
  return products.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category?.name ?? null,
    giftOnly: p.giftOnly,
    status: p.status,
    hsnCode: p.hsnCode ?? "",
    gstRate: p.gstRate === null ? null : Number(p.gstRate),
  }));
}

export class ProductTaxError extends Error {}

/** Saves HSN codes and GST rates for several products at once. */
export async function saveProductTaxRows(
  rows: { id: string; hsnCode: string | null; gstRate: number | null }[],
  actor: AuditActor,
): Promise<number> {
  for (const row of rows) {
    if (row.hsnCode && !/^\d{4,8}$/.test(row.hsnCode))
      throw new ProductTaxError("HSN codes are 4 to 8 digits, numbers only.");
    if (row.gstRate !== null && (row.gstRate < 0 || row.gstRate > 40))
      throw new ProductTaxError("GST rates are between 0% and 40%.");
  }
  const before = await prisma.product.findMany({
    where: { id: { in: rows.map((r) => r.id) }, deletedAt: null },
    select: { id: true, hsnCode: true, gstRate: true },
  });
  const changed = rows.filter((row) => {
    const old = before.find((b) => b.id === row.id);
    if (!old) return false;
    const oldRate = old.gstRate === null ? null : Number(old.gstRate);
    return (
      (old.hsnCode ?? null) !== (row.hsnCode || null) || oldRate !== row.gstRate
    );
  });
  if (changed.length === 0) return 0;
  await prisma.$transaction(async (tx) => {
    for (const row of changed) {
      const old = before.find((b) => b.id === row.id)!;
      await tx.product.update({
        where: { id: row.id },
        data: {
          hsnCode: row.hsnCode || null,
          gstRate:
            row.gstRate === null ? null : new Prisma.Decimal(row.gstRate),
        },
      });
      await writeAuditLog(
        {
          staffUserId: actor.staffUserId,
          action: "product.tax",
          entityType: "Product",
          entityId: row.id,
          beforeState: {
            hsnCode: old.hsnCode,
            gstRate: old.gstRate === null ? null : Number(old.gstRate),
          },
          afterState: { hsnCode: row.hsnCode || null, gstRate: row.gstRate },
        },
        tx,
      );
    }
  });
  return changed.length;
}
