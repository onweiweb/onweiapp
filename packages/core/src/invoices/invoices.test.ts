import { describe, expect, it } from "vitest";
import {
  buildCreditNote,
  buildInvoice,
  taxOf,
  type InvoiceSource,
} from "./buildInvoice";
import { cleanGstin, gstStateCode, stateCodeFromGstin } from "./gstStates";
import {
  cleanInvoicePrefix,
  fiscalYearOf,
  formatInvoiceNumber,
} from "./invoiceNumber";
import { paymentText, renderInvoicePdf, safe } from "./invoicePdf";

const TELANGANA_GSTIN = "36ABCDE1234F1Z5";

function source(overrides: Partial<InvoiceSource> = {}): InvoiceSource {
  return {
    type: "INVOICE",
    number: "ONW/2627/00001",
    issuedAt: new Date("2026-12-14T06:00:00Z"),
    orderNumber: "ONW1021",
    orderDate: new Date("2026-12-10T06:00:00Z"),
    paymentMethod: "RAZORPAY",
    seller: {
      name: "Onwei Sports Pvt Ltd",
      address: "Hyderabad",
      gstin: TELANGANA_GSTIN,
      cin: null,
      stateCode: "36",
      email: null,
    },
    buyer: {
      name: "Asha",
      addressLines: ["1 Street"],
      phone: null,
      email: null,
      state: "Karnataka",
    },
    lines: [
      {
        description: "Pilates mat",
        quantity: 1,
        unitPrice: 299_900,
        discount: 30_000,
        total: 269_900,
        orderRate: 18,
        productRate: 18,
        hsn: "95069190",
        free: false,
      },
    ],
    shippingFee: 0,
    codFee: 0,
    orderTotal: 269_900,
    defaultRate: null,
    defaultHsn: null,
    footerNote: null,
    signatory: null,
    ...overrides,
  };
}

describe("taxOf", () => {
  it("takes the GST out of an inclusive amount", () => {
    expect(taxOf(269_900, 18)).toBe(41_171);
    expect(taxOf(100_000, 5)).toBe(4_762);
    expect(taxOf(100_000, 0)).toBe(0);
  });
});

describe("buildInvoice", () => {
  it("charges IGST when delivered to another state (the plan's example)", () => {
    const inv = buildInvoice(source());
    expect(inv.title).toBe("Tax Invoice");
    expect(inv.interState).toBe(true);
    expect(inv.placeOfSupply).toBe("Karnataka (29)");
    expect(inv.totals).toEqual({
      taxable: 2287.29,
      cgst: 0,
      sgst: 0,
      igst: 411.71,
      roundOff: 0,
      total: 2699,
    });
    expect(inv.warnings).toEqual([]);
  });

  it("splits CGST and SGST in the same state", () => {
    const inv = buildInvoice(
      source({ buyer: { ...source().buyer, state: "telangana" } }),
    );
    expect(inv.interState).toBe(false);
    expect(inv.totals.cgst).toBe(205.86);
    expect(inv.totals.sgst).toBe(205.85);
    expect(inv.totals.igst).toBe(0);
  });

  it("taxes delivery and COD fees at the main item's rate and HSN", () => {
    const base = source();
    const inv = buildInvoice(
      source({
        lines: [
          base.lines[0]!,
          {
            ...base.lines[0]!,
            description: "Paddle",
            orderRate: 5,
            productRate: 5,
            hsn: "95069990",
            total: 100_000,
            unitPrice: 100_000,
            discount: 0,
          },
        ],
        shippingFee: 9_900,
        codFee: 4_900,
        paymentMethod: "COD",
        orderTotal: 269_900 + 100_000 + 9_900 + 4_900,
      }),
    );
    const fees = inv.lines.filter(
      (l) => l.description.includes("charges") || l.description.includes("fee"),
    );
    expect(fees.map((f) => [f.rate, f.hsn])).toEqual([
      [18, "95069190"],
      [18, "95069190"],
    ]);
    expect(inv.totals.total).toBe(3847);
    expect(inv.summary.map((s) => s.rate)).toEqual([18, 5]);
  });

  it("falls back for missing rate, HSN and state without throwing", () => {
    const inv = buildInvoice(
      source({
        buyer: { ...source().buyer, state: null },
        lines: [
          {
            ...source().lines[0]!,
            orderRate: null,
            productRate: null,
            hsn: null,
          },
        ],
        defaultRate: 12,
        defaultHsn: "9506",
      }),
    );
    expect(inv.lines[0]!.rate).toBe(12);
    expect(inv.lines[0]!.hsn).toBe("9506");
    expect(inv.interState).toBe(false);
    expect(inv.warnings.length).toBe(3);
  });

  it("uses 0% when there's no rate anywhere, and 'Invoice' without a GSTIN", () => {
    const inv = buildInvoice(
      source({
        seller: { ...source().seller, gstin: null, stateCode: null },
        lines: [{ ...source().lines[0]!, orderRate: null, productRate: null }],
      }),
    );
    expect(inv.title).toBe("Invoice");
    expect(inv.lines[0]!.rate).toBe(0);
    expect(inv.totals.total).toBe(2699);
  });

  it("shows free gifts at zero with no warnings, and matches the order total with a round off", () => {
    const inv = buildInvoice(
      source({
        lines: [
          source().lines[0]!,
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
        orderTotal: 269_950,
      }),
    );
    expect(inv.lines[1]!.description).toBe("Mystery box (free: Lap 1 gift)");
    expect(inv.lines[1]!.total).toBe(0);
    expect(inv.totals.roundOff).toBe(0.5);
    expect(inv.totals.total).toBe(2699.5);
    expect(inv.warnings).toEqual([]);
  });
});

describe("buildCreditNote", () => {
  it("spreads a refund over the lines and keeps each rate", () => {
    const base = source();
    const inv = buildInvoice(
      source({
        lines: [
          base.lines[0]!,
          {
            ...base.lines[0]!,
            description: "Paddle",
            orderRate: 5,
            total: 100_000,
            unitPrice: 100_000,
            discount: 0,
          },
        ],
        orderTotal: 369_900,
      }),
    );
    const note = buildCreditNote(inv, {
      number: "ONWCN/2627/00001",
      issuedAt: new Date(),
      refund: 100_000,
      reason: "Return",
    });
    expect(note.type).toBe("CREDIT_NOTE");
    expect(note.creditFor?.number).toBe("ONW/2627/00001");
    expect(note.totals.total).toBe(1000);
    expect(note.lines.map((l) => l.rate)).toEqual([18, 5]);
    expect(note.lines.reduce((s, l) => s + Math.round(l.total * 100), 0)).toBe(
      100_000,
    );
  });

  it("never credits more than the invoice", () => {
    const inv = buildInvoice(source());
    const note = buildCreditNote(inv, {
      number: "X",
      issuedAt: new Date(),
      refund: 999_999,
      reason: null,
    });
    expect(note.totals.total).toBe(2699);
    expect(note.warnings.length).toBe(1);
  });
});

describe("states and GSTIN", () => {
  it("matches states loosely", () => {
    expect(gstStateCode("Tamil Nadu")).toBe("33");
    expect(gstStateCode(" new delhi ")).toBe("07");
    expect(gstStateCode("Orissa")).toBe("21");
    expect(gstStateCode("Narnia")).toBeNull();
    expect(gstStateCode("")).toBeNull();
  });
  it("checks GSTIN shape and reads the state", () => {
    expect(cleanGstin(" 36abcde1234f1z5 ")).toBe(TELANGANA_GSTIN);
    expect(cleanGstin("12345")).toBeNull();
    expect(cleanGstin("99ABCDE1234F1Z5")).toBeNull();
    expect(stateCodeFromGstin(TELANGANA_GSTIN)).toBe("36");
  });
});

describe("invoice numbers", () => {
  it("runs April to March in India time", () => {
    expect(fiscalYearOf(new Date("2026-03-31T18:29:00Z"))).toBe("2025-26");
    expect(fiscalYearOf(new Date("2026-03-31T18:31:00Z"))).toBe("2026-27");
    expect(fiscalYearOf(new Date("2027-01-15T00:00:00Z"))).toBe("2026-27");
  });
  it("fits in 16 characters", () => {
    expect(formatInvoiceNumber("ONW", "2026-27", 1)).toBe("ONW/2627/00001");
    expect(formatInvoiceNumber("ONWCN", "2026-27", 12)).toBe(
      "ONWCN/2627/00012",
    );
    expect(
      formatInvoiceNumber("LONGPX", "2026-27", 1).length,
    ).toBeLessThanOrEqual(16);
    expect(cleanInvoicePrefix("on-w 1!", "X")).toBe("ONW1");
    expect(cleanInvoicePrefix("", "ONW")).toBe("ONW");
  });
});

describe("renderInvoicePdf", () => {
  it("draws a PDF even with characters Helvetica can't print", async () => {
    const inv = buildInvoice(
      source({
        buyer: { ...source().buyer, name: "आशा ✨ Rao" },
        lines: [
          {
            ...source().lines[0]!,
            description: "Mat \u2014 \u201cPro\u201d \u20b9 edition ".repeat(6),
          },
        ],
        footerNote: "Thank you!",
      }),
    );
    const pdf = await renderInvoicePdf(inv);
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
    expect(safe("\u20b910 \u2014 ok")).toBe("Rs. 10 - ok");
  });
});

describe("payment line on the invoice", () => {
  it("shows the part payment split", () => {
    const inv = buildInvoice(
      source({ paymentMethod: "COD", codAdvance: 19900 }),
    );
    expect(inv.codAdvance).toBe(199);
    expect(paymentText(inv)).toBe(
      "Rs. 199.00 paid online, Rs. 2,500.00 cash on delivery",
    );
  });

  it("says cash on delivery or paid online otherwise", () => {
    expect(paymentText(buildInvoice(source({ paymentMethod: "COD" })))).toBe(
      "Cash on delivery",
    );
    expect(paymentText(buildInvoice(source()))).toBe("Paid online");
  });
});
