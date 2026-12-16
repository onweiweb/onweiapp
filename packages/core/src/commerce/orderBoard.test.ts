import { describe, expect, it } from "vitest";
import {
  formatInr,
  deliveryLabel,
  orderViewWhere,
  paymentLabel,
  type BoardOrderInput,
} from "./orderBoard";

const base: BoardOrderInput = {
  status: "CONFIRMED",
  kind: "STANDARD",
  paymentMethod: "RAZORPAY",
  paidAt: new Date(),
  codCollectedAt: null,
  total: 4200,
  courierName: null,
  trackingNumber: null,
  payments: [{ status: "SUCCESS", refundedAmount: 0 }],
};

describe("paymentLabel", () => {
  it("paid online", () => expect(paymentLabel(base).text).toBe("Paid"));
  it("cash on delivery due, then collected", () => {
    const cod = { ...base, paymentMethod: "COD", paidAt: null, payments: [] };
    expect(paymentLabel(cod).text).toBe("Cash on delivery, due");
    expect(paymentLabel({ ...cod, codCollectedAt: new Date() }).text).toBe(
      "Cash collected",
    );
  });
  it("partly and fully refunded", () => {
    expect(
      paymentLabel({
        ...base,
        payments: [{ status: "SUCCESS", refundedAmount: 1000 }],
      }).text,
    ).toBe("Partly refunded");
    expect(
      paymentLabel({
        ...base,
        payments: [{ status: "REFUNDED", refundedAmount: 4200 }],
      }).text,
    ).toBe("Refunded");
  });
  it("part payment: waiting for the advance, cash due, refund owed on cancel", () => {
    const part = {
      ...base,
      paymentMethod: "COD",
      codAdvance: 199,
      paidAt: null,
      status: "PENDING",
      payments: [],
    };
    expect(paymentLabel(part).text).toBe("Waiting for advance");
    expect(paymentLabel({ ...part, status: "CANCELLED" }).text).toBe(
      "Not paid",
    );
    const paid = {
      ...part,
      status: "CONFIRMED",
      paidAt: new Date(),
      payments: [{ status: "SUCCESS", refundedAmount: 0 }],
    };
    expect(paymentLabel(paid).text).toBe("Part paid, cash due");
    expect(paymentLabel({ ...paid, status: "CANCELLED" }).text).toBe(
      "Advance to refund",
    );
    expect(
      paymentLabel({
        ...paid,
        status: "CANCELLED",
        payments: [{ status: "REFUNDED", refundedAmount: 199 }],
      }).text,
    ).toBe("Refunded");
    expect(paymentLabel({ ...paid, codCollectedAt: new Date() }).text).toBe(
      "Cash collected",
    );
  });
  it("never paid", () =>
    expect(
      paymentLabel({ ...base, status: "CANCELLED", paidAt: null }).text,
    ).toBe("Not paid"));
});

describe("deliveryLabel", () => {
  it("a paid normal order is ready to ship", () =>
    expect(deliveryLabel(base).text).toBe("Ready to ship"));
  it("a paid pre-order shows its ship date until then", () => {
    const later = new Date(Date.now() + 10 * 86_400_000);
    expect(
      deliveryLabel({ ...base, kind: "PREORDER", shipsFrom: later }).text,
    ).toMatch(/^Ships from /);
    const passed = new Date(Date.now() - 86_400_000);
    expect(
      deliveryLabel({ ...base, kind: "PREORDER", shipsFrom: passed }).text,
    ).toBe("Ready to ship");
  });
  it("a booked courier and a shipment in transit", () => {
    expect(
      deliveryLabel({
        ...base,
        trackingNumber: "123",
        courierName: "Delhivery",
      }).text,
    ).toBe("Courier booked · Delhivery");
    expect(
      deliveryLabel({ ...base, status: "SHIPPED", courierName: "Delhivery" })
        .text,
    ).toBe("In transit · Delhivery");
  });
});

describe("formatInr", () => {
  it("uses Indian commas and drops empty paise", () => {
    expect(formatInr(158720)).toBe("₹1,58,720");
    expect(formatInr(4200.5)).toBe("₹4,200.50");
  });
});

describe("orderViewWhere", () => {
  it("keeps unpaid checkouts out of every tab but their own", () => {
    expect(JSON.stringify(orderViewWhere("all"))).toContain('"NOT"');
    expect(JSON.stringify(orderViewWhere("unpaid"))).toContain("PENDING");
  });
});
