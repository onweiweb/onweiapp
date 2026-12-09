import { describe, expect, it } from "vitest";
import {
  formatIstDate,
  formatIstDateTime,
  istSheetDateTime,
} from "./istFormat";

// 9 Dec 2026, 12:32 AM in India is still 8 Dec in UTC.
const justAfterMidnightIst = new Date("2026-12-08T19:02:00Z");

describe("India time formatting", () => {
  it("puts a just-after-midnight signup on the India date", () => {
    expect(formatIstDate(justAfterMidnightIst)).toBe("9 Dec 2026");
    expect(formatIstDateTime(justAfterMidnightIst)).toMatch(
      /^9 Dec 2026, 12:32\s?am$/i,
    );
    expect(istSheetDateTime(justAfterMidnightIst)).toBe("2026-12-09 00:32");
  });
});
