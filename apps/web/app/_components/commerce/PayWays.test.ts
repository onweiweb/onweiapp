import type { CartView } from "@onwei/core";
import { describe, expect, it } from "vitest";
import { payWaysFor } from "./PayWays";

const cart = {
  pricing: { total: 1020000, codFee: 0 },
  cash: { cod: null, partCod: null },
  cashTerms: { codFee: 4900, partCodFee: 0, partCodAdvance: 19900 },
} as unknown as CartView;

describe("payWaysFor, what's paid now and on delivery", () => {
  it("splits Partial COD into the advance and the rest", () => {
    const part = payWaysFor(cart).find((w) => w.choice === "PART_COD")!;
    expect(part.title).toBe("Partial COD");
    expect(part.amount).toBe("₹199 now");
    expect(part.split).toEqual({ now: 19900, onDelivery: 1000100, fee: 0 });
  });

  it("puts the whole cash on delivery total, fee included, at the door", () => {
    const cod = payWaysFor(cart).find((w) => w.choice === "COD")!;
    expect(cod.split).toEqual({ now: 0, onDelivery: 1024900, fee: 4900 });
  });

  it("has no split for paying online, and no cash ways where cash is off", () => {
    expect(payWaysFor(cart)[0]!.split).toBeUndefined();
    expect(payWaysFor(cart, { codOffHere: true })).toHaveLength(1);
  });
});
