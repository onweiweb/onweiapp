import { describe, expect, it } from "vitest";
import {
  countOrderViews,
  formatInr,
  deliveryLabel,
  orderViewOf,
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
  it("never paid", () =>
    expect(
      paymentLabel({ ...base, status: "CANCELLED", paidAt: null }).text,
    ).toBe("Not paid"));
});

describe("deliveryLabel", () => {
  it("a paid normal order is ready to ship", () =>
    expect(deliveryLabel(base).text).toBe("Ready to ship"));
  it("a paid pre-order waits for stock", () =>
    expect(deliveryLabel({ ...base, kind: "PREORDER" }).text).toBe(
      "Awaiting stock",
    ));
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

describe("order views", () => {
  it("puts each order under one tab", () => {
    expect(orderViewOf("CONFIRMED", "STANDARD")).toBe("to_ship");
    expect(orderViewOf("CONFIRMED", "PREORDER")).toBe("awaiting_stock");
    expect(orderViewOf("OUT_FOR_DELIVERY", "STANDARD")).toBe("in_transit");
    expect(orderViewOf("REFUNDED", "STANDARD")).toBe("returns");
    expect(orderViewOf("PENDING", "STANDARD")).toBeNull();
  });
  it("counts tabs and the total", () => {
    const counts = countOrderViews([
      { status: "CONFIRMED", kind: "PREORDER", _count: { _all: 5 } },
      { status: "DELIVERED", kind: "STANDARD", _count: { _all: 2 } },
    ]);
    expect(counts.awaiting_stock).toBe(5);
    expect(counts.delivered).toBe(2);
    expect(counts.all).toBe(7);
  });
});

describe("formatInr", () => {
  it("uses Indian commas and drops empty paise", () => {
    expect(formatInr(158720)).toBe("₹1,58,720");
    expect(formatInr(4200.5)).toBe("₹4,200.50");
  });
});
