import { describe, expect, it } from "vitest";
import { hogqlTime, istDate, parseAnalyticsDay, rangeWindow } from "./range";

// 16 Dec 2026, 00:30 in India (19:00 UTC on the 15th).
const now = new Date("2026-12-15T19:00:00Z");

describe("istDate", () => {
  it("uses India's date, not UTC's", () => {
    expect(istDate(now)).toBe("2026-12-16");
    expect(istDate(now, 1)).toBe("2026-12-15");
  });
});

describe("parseAnalyticsDay", () => {
  it("takes today and past days", () => {
    expect(parseAnalyticsDay("2026-12-16", now)).toBe("2026-12-16");
    expect(parseAnalyticsDay("2026-03-01", now)).toBe("2026-03-01");
  });
  it("refuses the future, made-up dates, junk and over a year back", () => {
    expect(parseAnalyticsDay("2026-12-17", now)).toBeNull();
    expect(parseAnalyticsDay("2026-02-31", now)).toBeNull();
    expect(parseAnalyticsDay("today", now)).toBeNull();
    expect(parseAnalyticsDay("2025-12-01", now)).toBeNull();
    expect(parseAnalyticsDay(undefined, now)).toBeNull();
  });
});

describe("rangeWindow", () => {
  it("covers one India day, midnight to midnight", () => {
    const { from, to } = rangeWindow({ days: 7, day: "2026-12-15" });
    expect(hogqlTime(from)).toBe("2026-12-14 18:30:00");
    expect(hogqlTime(to)).toBe("2026-12-15 18:30:00");
  });
  it("otherwise the last N days up to now", () => {
    const { from, to } = rangeWindow({ days: 7 }, now);
    expect(now.getTime() - from.getTime()).toBe(7 * 86_400_000);
    expect(to.getTime()).toBeGreaterThan(now.getTime());
  });
});
