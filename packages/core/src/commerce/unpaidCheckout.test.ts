import { describe, expect, it } from "vitest";
import { isUnpaidCheckout } from "./unpaidCheckout";

describe("isUnpaidCheckout", () => {
  it("is a cancelled online order that was never paid", () => {
    expect(
      isUnpaidCheckout({
        status: "CANCELLED",
        paymentMethod: "RAZORPAY",
        paidAt: null,
      }),
    ).toBe(true);
  });
  it("is not a paid order that was cancelled later", () => {
    expect(
      isUnpaidCheckout({
        status: "CANCELLED",
        paymentMethod: "RAZORPAY",
        paidAt: new Date(),
      }),
    ).toBe(false);
  });
  it("is not a cash on delivery cancellation or an open order", () => {
    expect(
      isUnpaidCheckout({
        status: "CANCELLED",
        paymentMethod: "COD",
        paidAt: null,
      }),
    ).toBe(false);
    expect(
      isUnpaidCheckout({
        status: "PENDING",
        paymentMethod: "RAZORPAY",
        paidAt: null,
      }),
    ).toBe(false);
  });
  it("is a part payment order whose advance was never paid", () => {
    expect(
      isUnpaidCheckout({
        status: "CANCELLED",
        paymentMethod: "COD",
        paidAt: null,
        codAdvance: 199,
      }),
    ).toBe(true);
  });
});
