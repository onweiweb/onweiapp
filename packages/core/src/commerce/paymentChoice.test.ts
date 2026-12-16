import { describe, expect, it } from "vitest";
import {
  cashChoiceProblem,
  cashDueAtDoor,
  cashFeeFor,
  engineMethodOf,
  isPartCod,
  paymentSplit,
  type CashRules,
} from "./paymentChoice";

const rules: CashRules = {
  codEnabled: true,
  codPreorderEnabled: false,
  codFee: 4900,
  codMinOrder: null,
  codMaxOrder: 500000,
  partCodEnabled: true,
  partCodPreorderEnabled: true,
  partCodAdvance: 19900,
  partCodFee: 0,
};

describe("payment choices", () => {
  it("tells the pricing engine part payment is cash", () => {
    expect(engineMethodOf("PART_COD")).toBe("COD");
    expect(engineMethodOf("COD")).toBe("COD");
    expect(engineMethodOf("RAZORPAY")).toBe("RAZORPAY");
    expect(engineMethodOf(null)).toBeNull();
  });

  it("uses each cash option's own fee", () => {
    expect(cashFeeFor(rules, "COD")).toBe(4900);
    expect(cashFeeFor({ ...rules, partCodFee: 2000 }, "PART_COD")).toBe(2000);
    expect(cashFeeFor(rules, "RAZORPAY")).toBe(0);
    expect(cashFeeFor(rules, null)).toBe(0);
  });

  it("switches each option on per order type", () => {
    const normal = { total: 150000, preorder: false };
    const preorder = { total: 150000, preorder: true };
    expect(cashChoiceProblem(rules, "COD", normal)).toBeNull();
    expect(cashChoiceProblem(rules, "COD", preorder)).toBe("OFF");
    expect(cashChoiceProblem(rules, "PART_COD", preorder)).toBeNull();
    expect(
      cashChoiceProblem(
        { ...rules, partCodEnabled: false },
        "PART_COD",
        normal,
      ),
    ).toBe("OFF");
  });

  it("applies the order limits to both cash options", () => {
    const big = { total: 600000, preorder: false };
    expect(cashChoiceProblem(rules, "COD", big)).toBe("ABOVE_MAX");
    expect(cashChoiceProblem(rules, "PART_COD", big)).toBe("ABOVE_MAX");
    const withMin = { ...rules, codMinOrder: 50000 };
    expect(
      cashChoiceProblem(withMin, "PART_COD", { total: 40000, preorder: false }),
    ).toBe("BELOW_MIN");
  });

  it("refuses part payment when the advance would cover the whole order", () => {
    expect(
      cashChoiceProblem(rules, "PART_COD", { total: 19900, preorder: false }),
    ).toBe("ADVANCE_COVERS_TOTAL");
    expect(
      cashChoiceProblem(rules, "PART_COD", { total: 20000, preorder: false }),
    ).toBeNull();
  });

  it("splits what's paid now and at the door", () => {
    expect(paymentSplit("PART_COD", 130000, 19900)).toEqual({
      payNow: 19900,
      payOnDelivery: 110100,
    });
    expect(paymentSplit("COD", 130000, 19900)).toEqual({
      payNow: 0,
      payOnDelivery: 130000,
    });
    expect(paymentSplit("RAZORPAY", 130000, 19900)).toEqual({
      payNow: 130000,
      payOnDelivery: 0,
    });
    expect(paymentSplit(null, 130000, 19900).payOnDelivery).toBe(0);
  });

  it("works out the cash still due on an order", () => {
    expect(
      cashDueAtDoor({ paymentMethod: "COD", total: 130000, codAdvance: 19900 }),
    ).toBe(110100);
    expect(
      cashDueAtDoor({ paymentMethod: "COD", total: 130000, codAdvance: 0 }),
    ).toBe(130000);
    expect(
      cashDueAtDoor({
        paymentMethod: "RAZORPAY",
        total: 130000,
        codAdvance: 0,
      }),
    ).toBe(0);
    expect(isPartCod({ paymentMethod: "COD", codAdvance: 19900 })).toBe(true);
    expect(isPartCod({ paymentMethod: "COD", codAdvance: 0 })).toBe(false);
  });
});
