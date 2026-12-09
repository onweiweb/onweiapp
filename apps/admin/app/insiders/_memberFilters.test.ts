import { describe, expect, it } from "vitest";
import {
  hasMemberFilters,
  memberFilterQuery,
  memberFiltersFrom,
} from "./_memberFilters";

describe("Members filters from the link", () => {
  it("keeps valid values and drops the rest", () => {
    const filters = memberFiltersFrom({
      q: "  priya ",
      fitness: "high",
      address: "maybe",
      emails: "off",
      from: "2026-12-01",
      to: "yesterday",
    });
    expect(filters).toEqual({
      search: "priya",
      fitness: "high",
      linkSource: undefined,
      address: undefined,
      emails: "off",
      from: "2026-12-01",
      to: undefined,
    });
    expect(hasMemberFilters(filters)).toBe(true);
    expect(hasMemberFilters(memberFiltersFrom({}))).toBe(false);
  });

  it("round-trips into the CSV link", () => {
    const query = memberFilterQuery(
      memberFiltersFrom({ q: "priya", source: "instagram", fitness: "low" }),
    );
    expect(query).toBe("q=priya&fitness=low&source=instagram");
    expect(
      memberFiltersFrom(Object.fromEntries(new URLSearchParams(query))),
    ).toMatchObject({
      search: "priya",
      linkSource: "instagram",
      fitness: "low",
    });
  });
});
