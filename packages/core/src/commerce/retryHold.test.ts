import { describe, expect, it } from "vitest";
import { MIN_RETRY_PAYMENT_MS, retryHoldEnd } from "./orders";

const now = new Date("2026-12-11T15:50:00Z");
const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

describe("retryHoldEnd", () => {
  it("keeps the hold when there's enough time left to pay", () => {
    expect(retryHoldEnd(at(10), now)).toEqual(at(10));
  });

  it("tops a short hold up so UPI has time to finish", () => {
    expect(retryHoldEnd(at(1), now)).toEqual(
      new Date(now.getTime() + MIN_RETRY_PAYMENT_MS),
    );
  });

  it("gives no retry once the hold has ended", () => {
    expect(retryHoldEnd(at(0), now)).toBeNull();
    expect(retryHoldEnd(at(-5), now)).toBeNull();
  });
});
