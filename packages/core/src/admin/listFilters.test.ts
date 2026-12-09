import { describe, expect, it } from "vitest";
import {
  filterDate,
  filterOneOf,
  filterQuery,
  filterText,
  istDayRange,
} from "./listFilters";

describe("admin list filters", () => {
  it("trims and caps search text, empty is undefined", () => {
    expect(filterText("  pilates ")).toBe("pilates");
    expect(filterText("   ")).toBeUndefined();
    expect(filterText(undefined)).toBeUndefined();
    expect(filterText("abcdef", 3)).toBe("abc");
  });

  it("accepts only listed options", () => {
    const options = ["OPEN", "CLOSED"] as const;
    expect(filterOneOf("OPEN", options)).toBe("OPEN");
    expect(filterOneOf("open", options)).toBeUndefined();
    expect(filterOneOf(undefined, options)).toBeUndefined();
  });

  it("accepts only real YYYY-MM-DD dates", () => {
    expect(filterDate("2026-12-09")).toBe("2026-12-09");
    expect(filterDate("2026-13-40")).toBeUndefined();
    expect(filterDate("9 Dec")).toBeUndefined();
  });

  it("turns India dates into an inclusive range", () => {
    expect(istDayRange(undefined, undefined)).toBeUndefined();
    const range = istDayRange("2026-12-01", "2026-12-01");
    expect(range?.gte?.toISOString()).toBe("2026-11-30T18:30:00.000Z");
    expect(range?.lt?.toISOString()).toBe("2026-12-01T18:30:00.000Z");
    expect(istDayRange("bad", "2026-12-01")?.gte).toBeUndefined();
  });

  it("builds a query string from set values only", () => {
    expect(filterQuery({ q: "abc", status: undefined, from: "" })).toBe(
      "q=abc",
    );
  });
});
