/**
 * Draws an invoice or credit note as an A4 PDF from its frozen snapshot.
 * Runs on request (download, email attachment, preview) and stores nothing,
 * so the same snapshot always gives the same document. pdf-lib's built-in
 * Helvetica keeps it small and fast (no fonts to fetch); it can only draw
 * Latin characters, so every string passes through `safe` first and an odd
 * character in a product or customer name prints as "?" instead of failing.
 */
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import type { InvoiceSnapshot } from "./buildInvoice";

const PAGE: [number, number] = [595.28, 841.89];
const MARGIN = 40;
const INK = rgb(0.09, 0.13, 0.27);
const MUTED = rgb(0.4, 0.43, 0.5);
const LINE = rgb(0.82, 0.84, 0.88);

/** Keeps only characters Helvetica (WinAnsi) can draw. */
export function safe(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/₹/g, "Rs. ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/…/g, "...")
    .replace(/[\t\r\n]+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const date = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));

function wrap(
  text: string,
  font: PDFFont,
  size: number,
  width: number,
): string[] {
  const words = safe(text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width) current = next;
    else {
      if (current) lines.push(current);
      // A single word wider than the column is cut to fit.
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
        let cut = rest.length - 1;
        while (
          cut > 1 &&
          font.widthOfTextAtSize(rest.slice(0, cut), size) > width
        )
          cut -= 1;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      current = rest;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

/** "Paid online", "Cash on delivery", or the part payment split. */
export function paymentText(invoice: InvoiceSnapshot): string {
  if (invoice.paymentMethod !== "COD") return "Paid online";
  const advance = invoice.codAdvance ?? 0;
  if (advance <= 0 || invoice.type === "CREDIT_NOTE") return "Cash on delivery";
  const rest = Math.max(0, invoice.totals.total - advance);
  return `Rs. ${money(advance)} paid online, Rs. ${money(rest)} cash on delivery`;
}

export async function renderInvoicePdf(
  invoice: InvoiceSnapshot,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(safe(`${invoice.title} ${invoice.number}`));
  doc.setAuthor(safe(invoice.seller.name));
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page: PDFPage = doc.addPage(PAGE);
  let y = PAGE[1] - MARGIN;
  const right = PAGE[0] - MARGIN;
  const width = right - MARGIN;

  const text = (
    value: string,
    x: number,
    opts: {
      size?: number;
      font?: PDFFont;
      color?: typeof INK;
      align?: "left" | "right";
    } = {},
  ) => {
    const size = opts.size ?? 9;
    const font = opts.font ?? regular;
    const clean = safe(value);
    const drawX =
      opts.align === "right" ? x - font.widthOfTextAtSize(clean, size) : x;
    page.drawText(clean, { x: drawX, y, size, font, color: opts.color ?? INK });
  };
  const rule = (at = y) =>
    page.drawLine({
      start: { x: MARGIN, y: at },
      end: { x: right, y: at },
      thickness: 0.6,
      color: LINE,
    });
  const ensure = (needed: number) => {
    if (y - needed > MARGIN + 30) return;
    page = doc.addPage(PAGE);
    y = PAGE[1] - MARGIN;
  };

  // Heading: title and number on the right, seller on the left.
  text(invoice.title.toUpperCase(), right, {
    size: 16,
    font: bold,
    align: "right",
  });
  text(invoice.seller.name, MARGIN, { size: 13, font: bold });
  y -= 18;
  text(`No. ${invoice.number}`, right, { font: bold, align: "right" });
  const sellerLines = [
    ...wrap(invoice.seller.address ?? "", regular, 8.5, width * 0.55),
    invoice.seller.gstin ? `GSTIN: ${invoice.seller.gstin}` : "",
    invoice.seller.stateName
      ? `State: ${invoice.seller.stateName} (${invoice.seller.stateCode})`
      : "",
    invoice.seller.cin ? `CIN: ${invoice.seller.cin}` : "",
    invoice.seller.email ?? "",
  ].filter(Boolean);
  const meta = [
    `Date: ${date(invoice.issuedAt)}`,
    `Order: ${invoice.orderNumber} (${date(invoice.orderDate)})`,
    `Payment: ${paymentText(invoice)}`,
    invoice.creditFor
      ? `Against invoice: ${invoice.creditFor.number} (${date(invoice.creditFor.issuedAt)})`
      : "",
  ].filter(Boolean);
  for (let i = 0; i < Math.max(sellerLines.length, meta.length); i += 1) {
    y -= 12;
    if (sellerLines[i])
      text(sellerLines[i]!, MARGIN, { size: 8.5, color: MUTED });
    if (meta[i]) text(meta[i]!, right, { size: 8.5, align: "right" });
  }

  // Buyer and place of supply.
  y -= 18;
  rule(y + 8);
  y -= 6;
  text("BILL TO / SHIP TO", MARGIN, { size: 8, font: bold, color: MUTED });
  text("PLACE OF SUPPLY", right, {
    size: 8,
    font: bold,
    color: MUTED,
    align: "right",
  });
  y -= 13;
  text(invoice.buyer.name, MARGIN, { size: 10, font: bold });
  text(invoice.placeOfSupply, right, { size: 9, align: "right" });
  const buyerLines = [
    ...invoice.buyer.addressLines.flatMap((l) =>
      wrap(l, regular, 8.5, width * 0.6),
    ),
    invoice.buyer.phone ? `Phone: ${invoice.buyer.phone}` : "",
    invoice.buyer.email ? `Email: ${invoice.buyer.email}` : "",
  ].filter(Boolean);
  y -= 11;
  text(
    invoice.interState
      ? "IGST applies (another state)"
      : "CGST + SGST apply (same state)",
    right,
    {
      size: 8,
      color: MUTED,
      align: "right",
    },
  );
  y += 11;
  for (const line of buyerLines) {
    y -= 11;
    text(line, MARGIN, { size: 8.5, color: MUTED });
  }

  // Lines table.
  const cols = invoice.interState
    ? {
        item: MARGIN,
        hsn: 262,
        qty: 318,
        taxable: 388,
        rate: 420,
        tax: 478,
        total: right,
      }
    : {
        item: MARGIN,
        hsn: 236,
        qty: 288,
        taxable: 350,
        rate: 380,
        tax: 478,
        total: right,
      };
  const itemWidth = cols.hsn - cols.item - 8;
  y -= 22;
  rule(y + 12);
  const header = (
    label: string,
    x: number,
    align: "left" | "right" = "right",
  ) => text(label, x, { size: 7.5, font: bold, color: MUTED, align });
  header("ITEM", cols.item, "left");
  header("HSN", cols.hsn, "left");
  header("QTY", cols.qty);
  header("TAXABLE", cols.taxable);
  header("GST", cols.rate);
  header(invoice.interState ? "IGST" : "CGST + SGST", cols.tax);
  header("AMOUNT", cols.total);
  y -= 6;
  rule();
  for (const line of invoice.lines) {
    const desc = wrap(line.description, regular, 8.5, itemWidth);
    ensure(desc.length * 11 + 12);
    y -= 13;
    text(desc[0]!, cols.item, { size: 8.5 });
    text(line.hsn ?? "-", cols.hsn, { size: 8.5 });
    text(String(line.quantity), cols.qty, { size: 8.5, align: "right" });
    text(money(line.taxable), cols.taxable, { size: 8.5, align: "right" });
    text(`${line.rate}%`, cols.rate, { size: 8.5, align: "right" });
    text(
      invoice.interState
        ? money(line.igst)
        : `${money(line.cgst)} + ${money(line.sgst)}`,
      cols.tax,
      { size: 8.5, align: "right" },
    );
    text(money(line.total), cols.total, { size: 8.5, align: "right" });
    for (const more of desc.slice(1)) {
      y -= 10;
      text(more, cols.item, { size: 8.5 });
    }
    if (line.discount > 0) {
      y -= 10;
      text(`Includes discount of Rs. ${money(line.discount)}`, cols.item, {
        size: 7.5,
        color: MUTED,
      });
    }
  }
  y -= 8;
  rule();

  // Totals.
  const totalRow = (label: string, value: string, strong = false) => {
    ensure(14);
    y -= 13;
    text(label, cols.tax, {
      size: strong ? 10 : 8.5,
      font: strong ? bold : regular,
      align: "right",
    });
    text(value, cols.total, {
      size: strong ? 10 : 8.5,
      font: strong ? bold : regular,
      align: "right",
    });
  };
  totalRow("Taxable value", money(invoice.totals.taxable));
  if (invoice.interState) totalRow("IGST", money(invoice.totals.igst));
  else {
    totalRow("CGST", money(invoice.totals.cgst));
    totalRow("SGST", money(invoice.totals.sgst));
  }
  if (invoice.totals.roundOff !== 0)
    totalRow("Round off", money(invoice.totals.roundOff));
  totalRow(
    invoice.type === "CREDIT_NOTE" ? "Total credited (Rs.)" : "Total (Rs.)",
    money(invoice.totals.total),
    true,
  );
  y -= 12;
  text("Prices include GST.", cols.total, {
    size: 7.5,
    color: MUTED,
    align: "right",
  });

  // Tax summary by HSN and rate.
  if (invoice.summary.length > 0) {
    ensure(40 + invoice.summary.length * 12);
    y -= 26;
    text("TAX SUMMARY", MARGIN, { size: 8, font: bold, color: MUTED });
    y -= 6;
    rule();
    for (const row of invoice.summary) {
      y -= 12;
      text(`HSN ${row.hsn ?? "-"} at ${row.rate}%`, MARGIN, { size: 8 });
      text(`Taxable ${money(row.taxable)}`, 300, { size: 8, align: "right" });
      text(
        invoice.interState
          ? `IGST ${money(row.igst)}`
          : `CGST ${money(row.cgst)}  SGST ${money(row.sgst)}`,
        478,
        { size: 8, align: "right" },
      );
      text(money(row.total), right, { size: 8, align: "right" });
    }
  }

  // Footer: note, signatory, computer generated line.
  ensure(70);
  y -= 30;
  if (invoice.footerNote) {
    for (const line of wrap(invoice.footerNote, regular, 8, width * 0.55)) {
      text(line, MARGIN, { size: 8, color: MUTED });
      y -= 10;
    }
    y += 10;
  }
  text(`For ${invoice.seller.name}`, right, {
    size: 8.5,
    font: bold,
    align: "right",
  });
  y -= 26;
  text(
    invoice.signatory
      ? `${invoice.signatory}, Authorised signatory`
      : "Authorised signatory",
    right,
    {
      size: 8,
      color: MUTED,
      align: "right",
    },
  );
  y -= 22;
  text(
    "This is a computer generated document and needs no signature.",
    MARGIN,
    { size: 7.5, color: MUTED },
  );

  return doc.save();
}
