import { describe, expect, it } from "vitest";
import { orderByLowestPrice } from "./shopOrderSort";

describe("orderByLowestPrice", () => {
  it("puts the cheapest first", () => {
    expect(
      orderByLowestPrice([
        { id: "a", lowestPrice: 4999 },
        { id: "b", lowestPrice: 1999 },
        { id: "c", lowestPrice: 2999 },
      ]),
    ).toEqual(["b", "c", "a"]);
  });

  it("keeps the current order for equal prices", () => {
    expect(
      orderByLowestPrice([
        { id: "a", lowestPrice: 100 },
        { id: "b", lowestPrice: 100 },
        { id: "c", lowestPrice: 50 },
      ]),
    ).toEqual(["c", "a", "b"]);
  });
});
