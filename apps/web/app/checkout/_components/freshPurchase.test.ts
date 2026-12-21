import { describe, expect, it } from "vitest";
import { isFreshPurchase } from "./freshPurchase";

const now = new Date("2026-12-21T12:00:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

describe("isFreshPurchase", () => {
  it("reports a sale paid just now, even if the order was placed earlier", () => {
    expect(isFreshPurchase({ paidAt: ago(1), placedAt: ago(90) }, now)).toBe(
      true,
    );
  });

  it("stays quiet when the thank-you page is opened again later", () => {
    expect(isFreshPurchase({ paidAt: ago(61), placedAt: ago(62) }, now)).toBe(
      false,
    );
  });

  it("goes by when a cash on delivery order was placed", () => {
    expect(isFreshPurchase({ paidAt: null, placedAt: ago(5) }, now)).toBe(true);
    expect(isFreshPurchase({ paidAt: null, placedAt: ago(180) }, now)).toBe(
      false,
    );
  });
});
