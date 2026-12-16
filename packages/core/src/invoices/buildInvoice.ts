/**
 * Builds the frozen copy of an invoice (or credit note) from an order's
 * numbers. Pure: no database, no network, so it is the one place the GST maths
 * lives and it is fully unit tested. Prices are GST inclusive, so the tax is
 * taken out of each line's amount (amount x rate / (100 + rate)).
 *
 * Nothing here throws on missing information: each gap falls back (product
 * rate, default rate, 0%) and is listed in `warnings` for staff to see.
 * All money is in paise inside; the snapshot stores rupees.
 */
import { gstStateCode, gstStateName } from "./gstStates";

export interface InvoiceSourceLine {
  description: string;
  sku?: string | null;
  quantity: number;
  /** GST-inclusive price of one unit before discounts, paise. */
  unitPrice: number;
  /** Discount on the whole line, paise. */
  discount: number;
  /** What the customer paid for the line, paise (unitPrice x qty - discount). */
  total: number;
  /** Rate saved on the order line when it was placed. */
  orderRate: number | null;
  /** The product's rate and HSN today (fallbacks). */
  productRate: number | null;
  hsn: string | null;
  free: boolean;
  freeReason?: string | null;
}

export interface InvoiceSource {
  type: "INVOICE" | "CREDIT_NOTE";
  number: string;
  issuedAt: Date;
  orderNumber: string;
  orderDate: Date;
  paymentMethod: "RAZORPAY" | "COD";
  /** Part payment: the advance paid online, paise (missing or 0 otherwise). */
  codAdvance?: number;
  seller: {
    name: string;
    address: string | null;
    gstin: string | null;
    cin: string | null;
    stateCode: string | null;
    email: string | null;
  };
  buyer: {
    name: string;
    addressLines: string[];
    phone: string | null;
    email: string | null;
    state: string | null;
  };
  lines: InvoiceSourceLine[];
  /** Paise. */
  shippingFee: number;
  codFee: number;
  /** What the order says the customer paid, paise. The invoice adds up to it. */
  orderTotal: number;
  defaultRate: number | null;
  defaultHsn: string | null;
  footerNote: string | null;
  signatory: string | null;
}

export interface InvoiceLineSnapshot {
  description: string;
  hsn: string | null;
  quantity: number;
  /** Rupees, GST inclusive. */
  unitPrice: number;
  discount: number;
  taxable: number;
  rate: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  free: boolean;
}

export interface TaxSummaryRow {
  hsn: string | null;
  rate: number;
  quantity: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export interface InvoiceSnapshot {
  version: 1;
  type: "INVOICE" | "CREDIT_NOTE";
  title: string;
  number: string;
  issuedAt: string;
  orderNumber: string;
  orderDate: string;
  paymentMethod: "RAZORPAY" | "COD";
  /** Part payment advance, rupees. Missing on invoices issued before it. */
  codAdvance?: number;
  seller: InvoiceSource["seller"] & { stateName: string | null };
  buyer: InvoiceSource["buyer"] & { stateCode: string | null };
  placeOfSupply: string;
  interState: boolean;
  lines: InvoiceLineSnapshot[];
  summary: TaxSummaryRow[];
  totals: {
    taxable: number;
    cgst: number;
    sgst: number;
    igst: number;
    roundOff: number;
    total: number;
  };
  creditFor: { number: string; issuedAt: string } | null;
  footerNote: string | null;
  signatory: string | null;
  warnings: string[];
}

const rupees = (paise: number) => Math.round(paise) / 100;

/** The GST part of a GST-inclusive amount, paise. */
export function taxOf(inclusivePaise: number, rate: number): number {
  if (rate <= 0 || inclusivePaise <= 0) return 0;
  return Math.round((inclusivePaise * rate) / (100 + rate));
}

interface Priced {
  description: string;
  hsn: string | null;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
  rate: number;
  free: boolean;
}

function splitLine(line: Priced, interState: boolean): InvoiceLineSnapshot {
  const tax = taxOf(line.total, line.rate);
  const half = Math.round(tax / 2);
  return {
    description: line.description,
    hsn: line.hsn,
    quantity: line.quantity,
    unitPrice: rupees(line.unitPrice),
    discount: rupees(line.discount),
    taxable: rupees(line.total - tax),
    rate: line.rate,
    cgst: interState ? 0 : rupees(half),
    sgst: interState ? 0 : rupees(tax - half),
    igst: interState ? rupees(tax) : 0,
    total: rupees(line.total),
    free: line.free,
  };
}

const usableRate = (rate: number | null | undefined): rate is number =>
  typeof rate === "number" && Number.isFinite(rate) && rate >= 0 && rate <= 40;

const cleanHsn = (hsn: string | null | undefined) => {
  const value = (hsn ?? "").replace(/\s+/g, "");
  return value || null;
};

/** Works out each line's rate and HSN, with fallbacks and warnings. */
function priceLines(source: InvoiceSource, warnings: string[]): Priced[] {
  const priced: Priced[] = [];
  for (const line of source.lines) {
    let rate: number;
    if (usableRate(line.orderRate)) rate = line.orderRate;
    else if (usableRate(line.productRate)) {
      rate = line.productRate;
      if (!line.free)
        warnings.push(
          `${line.description}: no GST rate saved on the order, used the product's ${rate}%.`,
        );
    } else if (usableRate(source.defaultRate)) {
      rate = source.defaultRate;
      if (!line.free)
        warnings.push(
          `${line.description}: no GST rate on the product, used the default ${rate}%.`,
        );
    } else {
      rate = 0;
      if (!line.free)
        warnings.push(
          `${line.description}: no GST rate anywhere, shown as 0%. Set it on the product.`,
        );
    }
    let hsn = cleanHsn(line.hsn);
    if (!hsn) {
      hsn = cleanHsn(source.defaultHsn);
      if (!line.free)
        warnings.push(
          hsn
            ? `${line.description}: no HSN code on the product, used the default ${hsn}.`
            : `${line.description}: no HSN code, left blank. Set it on the product.`,
        );
    }
    const quantity = Math.max(1, Math.round(line.quantity) || 1);
    const total = Math.max(0, Math.round(line.total));
    priced.push({
      description: line.free
        ? `${line.description} (free${line.freeReason ? `: ${line.freeReason}` : " gift"})`
        : line.description,
      hsn,
      quantity,
      unitPrice: Math.max(0, Math.round(line.unitPrice)),
      discount: Math.max(0, Math.round(line.discount)),
      total,
      rate,
      free: line.free,
    });
  }
  return priced;
}

/**
 * Delivery and cash on delivery fees follow the main item: same GST rate and
 * HSN as the highest-rate paid line (a "composite supply").
 */
function feeLines(source: InvoiceSource, items: Priced[]): Priced[] {
  const paid = items.filter((l) => !l.free && l.total > 0);
  const main = [...paid].sort((a, b) => b.rate - a.rate)[0];
  const rate =
    main?.rate ?? (usableRate(source.defaultRate) ? source.defaultRate : 0);
  const hsn = main?.hsn ?? cleanHsn(source.defaultHsn);
  const fees: Priced[] = [];
  const add = (description: string, amount: number) => {
    const total = Math.max(0, Math.round(amount));
    if (total <= 0) return;
    fees.push({
      description,
      hsn,
      quantity: 1,
      unitPrice: total,
      discount: 0,
      total,
      rate,
      free: false,
    });
  };
  add("Delivery charges", source.shippingFee);
  add("Cash on delivery fee", source.codFee);
  return fees;
}

function summarise(lines: InvoiceLineSnapshot[]): TaxSummaryRow[] {
  const rows = new Map<string, TaxSummaryRow>();
  for (const line of lines) {
    if (line.total <= 0) continue;
    const key = `${line.hsn ?? ""}|${line.rate}`;
    const row = rows.get(key) ?? {
      hsn: line.hsn,
      rate: line.rate,
      quantity: 0,
      taxable: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      total: 0,
    };
    row.quantity += line.quantity;
    row.taxable = rupees(row.taxable * 100 + line.taxable * 100);
    row.cgst = rupees(row.cgst * 100 + line.cgst * 100);
    row.sgst = rupees(row.sgst * 100 + line.sgst * 100);
    row.igst = rupees(row.igst * 100 + line.igst * 100);
    row.total = rupees(row.total * 100 + line.total * 100);
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.rate - a.rate);
}

function placeOf(source: InvoiceSource, warnings: string[]) {
  const sellerCode = source.seller.stateCode;
  const buyerCode = gstStateCode(source.buyer.state);
  if (!buyerCode)
    warnings.push(
      source.buyer.state
        ? `Couldn't match the delivery state "${source.buyer.state}", treated as the same state as the business.`
        : "No delivery state on the order, treated as the same state as the business.",
    );
  if (!sellerCode)
    warnings.push(
      "No GSTIN, so the business state is unknown. Treated as the same state.",
    );
  const interState = Boolean(
    buyerCode && sellerCode && buyerCode !== sellerCode,
  );
  const code = buyerCode ?? sellerCode;
  const name = gstStateName(code) ?? source.buyer.state ?? "Not known";
  return {
    interState,
    buyerCode,
    placeOfSupply: code ? `${name} (${code})` : name,
  };
}

function totalsOf(lines: InvoiceLineSnapshot[], target: number) {
  const sum = (pick: (l: InvoiceLineSnapshot) => number) =>
    lines.reduce((acc, l) => acc + Math.round(pick(l) * 100), 0);
  const lineTotal = sum((l) => l.total);
  const roundOff = target - lineTotal;
  return {
    totals: {
      taxable: rupees(sum((l) => l.taxable)),
      cgst: rupees(sum((l) => l.cgst)),
      sgst: rupees(sum((l) => l.sgst)),
      igst: rupees(sum((l) => l.igst)),
      roundOff: rupees(roundOff),
      total: rupees(target),
    },
    roundOff,
  };
}

function frame(
  source: InvoiceSource,
  lines: InvoiceLineSnapshot[],
  totals: InvoiceSnapshot["totals"],
  place: ReturnType<typeof placeOf>,
  warnings: string[],
  creditFor: InvoiceSnapshot["creditFor"],
): InvoiceSnapshot {
  return {
    version: 1,
    type: source.type,
    title:
      source.type === "CREDIT_NOTE"
        ? "Credit Note"
        : source.seller.gstin
          ? "Tax Invoice"
          : "Invoice",
    number: source.number,
    issuedAt: source.issuedAt.toISOString(),
    orderNumber: source.orderNumber,
    orderDate: source.orderDate.toISOString(),
    paymentMethod: source.paymentMethod,
    ...(source.codAdvance ? { codAdvance: rupees(source.codAdvance) } : {}),
    seller: {
      ...source.seller,
      stateName: gstStateName(source.seller.stateCode),
    },
    buyer: { ...source.buyer, stateCode: place.buyerCode },
    placeOfSupply: place.placeOfSupply,
    interState: place.interState,
    lines,
    summary: summarise(lines),
    totals,
    creditFor,
    footerNote: source.footerNote,
    signatory: source.signatory,
    warnings,
  };
}

/** The invoice for an order. Adds up to the order total exactly (round-off line). */
export function buildInvoice(source: InvoiceSource): InvoiceSnapshot {
  const warnings: string[] = [];
  const place = placeOf(source, warnings);
  const items = priceLines(source, warnings);
  const all = [...items, ...feeLines(source, items)];
  const lines = all.map((l) => splitLine(l, place.interState));
  const { totals, roundOff } = totalsOf(
    lines,
    Math.max(0, Math.round(source.orderTotal)),
  );
  if (Math.abs(roundOff) > 100)
    warnings.push(
      `The lines add up to ₹${rupees(Math.round(totals.total * 100) - roundOff)} but the order total is ₹${totals.total}. The difference is shown as round off.`,
    );
  return frame(source, lines, totals, place, warnings, null);
}

/**
 * A credit note for a refund on an invoiced order: the refund is spread over
 * the invoice's lines in proportion to what each line cost, so each line's
 * GST rate carries over. The last line takes the paise left over.
 */
export function buildCreditNote(
  invoice: InvoiceSnapshot,
  input: {
    number: string;
    issuedAt: Date;
    refund: number;
    reason: string | null;
  },
): InvoiceSnapshot {
  const warnings: string[] = [];
  const invoiceTotal = Math.round(invoice.totals.total * 100);
  let refund = Math.max(0, Math.round(input.refund));
  if (refund > invoiceTotal) {
    warnings.push(
      `The refund (₹${rupees(refund)}) is more than the invoice (₹${rupees(invoiceTotal)}), credited the invoice total.`,
    );
    refund = invoiceTotal;
  }
  const paidLines = invoice.lines.filter((l) => l.total > 0);
  const base = paidLines.reduce((acc, l) => acc + Math.round(l.total * 100), 0);
  const lines: InvoiceLineSnapshot[] = [];
  let left = refund;
  paidLines.forEach((line, index) => {
    const share =
      index === paidLines.length - 1
        ? left
        : base > 0
          ? Math.min(
              left,
              Math.round((refund * Math.round(line.total * 100)) / base),
            )
          : 0;
    left -= share;
    if (share <= 0) return;
    lines.push(
      splitLine(
        {
          description: `Refund: ${line.description}`,
          hsn: line.hsn,
          quantity: 1,
          unitPrice: share,
          discount: 0,
          total: share,
          rate: line.rate,
          free: false,
        },
        invoice.interState,
      ),
    );
  });
  const { totals } = totalsOf(lines, refund);
  return {
    ...invoice,
    type: "CREDIT_NOTE",
    title: "Credit Note",
    number: input.number,
    issuedAt: input.issuedAt.toISOString(),
    lines,
    summary: summarise(lines),
    totals,
    creditFor: { number: invoice.number, issuedAt: invoice.issuedAt },
    footerNote: input.reason ? `Reason: ${input.reason}` : invoice.footerNote,
    warnings,
  };
}
