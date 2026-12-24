import { describe, expect, it } from "vitest";
import { lineRupees, preorderShipLine } from "./commerce";

describe("preorderShipLine", () => {
  it("names the campaign's ship date", () => {
    expect(preorderShipLine({ shipsFrom: "2027-01-14T00:00:00+05:30" })).toBe(
      "Pre-orders start shipping after 14th January.",
    );
  });

  it("says nothing without a pre-order or a date", () => {
    expect(preorderShipLine(null)).toBeNull();
    expect(preorderShipLine({ shipsFrom: null })).toBeNull();
  });
});

describe("lineRupees", () => {
  it("shows an item's share of an order discount to the rupee", () => {
    expect(lineRupees(637934)).toBe("₹6,379");
    expect(lineRupees(637950)).toBe("₹6,380");
    expect(lineRupees(680000)).toBe("₹6,800");
  });
});
