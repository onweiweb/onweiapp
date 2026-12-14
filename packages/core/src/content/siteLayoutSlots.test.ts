import { describe, expect, it } from "vitest";
import {
  SITE_LAYOUTS,
  isDefaultLayout,
  parseStoredLayout,
  resolveLayout,
  resolveSiteLayouts,
  visibleIds,
} from "./siteLayoutSlots";

const navIds = SITE_LAYOUTS[0].items.map((item) => item.id);

describe("resolveLayout", () => {
  it("keeps the code's order when nothing is saved", () => {
    expect(visibleIds(resolveLayout("nav", null))).toEqual(navIds);
    expect(isDefaultLayout("nav", resolveLayout("nav", null))).toBe(true);
  });

  it("uses the saved order and hidden flags", () => {
    const entries = resolveLayout("nav", [
      { id: "insiders" },
      { id: "shopAll", hidden: true },
      { id: "pickleball" },
      { id: "pilates" },
      { id: "ourStory" },
    ]);
    expect(visibleIds(entries)).toEqual([
      "insiders",
      "pickleball",
      "pilates",
      "ourStory",
    ]);
    expect(isDefaultLayout("nav", entries)).toBe(false);
  });

  it("drops unknown and repeated ids and puts missing ones back in place", () => {
    const entries = resolveLayout("nav", [
      { id: "ourStory" },
      { id: "made-up" },
      { id: "ourStory", hidden: true },
      { id: "shopAll" },
    ]);
    // Missing ones go right after the item before them in the code's
    // order: pickleball after shopAll, pilates after pickleball, insiders
    // after ourStory.
    expect(entries.map((e) => e.id)).toEqual([
      "ourStory",
      "insiders",
      "shopAll",
      "pickleball",
      "pilates",
    ]);
    expect(entries.every((e) => !e.hidden)).toBe(true);
  });

  it("an unknown list is empty", () => {
    expect(resolveLayout("nope", null)).toEqual([]);
  });
});

describe("parseStoredLayout", () => {
  it("reads only lists of ids", () => {
    expect(parseStoredLayout(null)).toBeNull();
    expect(parseStoredLayout({ id: "x" })).toBeNull();
    expect(
      parseStoredLayout([{ id: "a", hidden: true }, { nope: 1 }, "b", null]),
    ).toEqual([{ id: "a", hidden: true }]);
  });
});

describe("resolveSiteLayouts", () => {
  it("shows drafts only in preview", () => {
    const rows = [
      {
        page: "nav",
        sections: null,
        draft: [{ id: "shopAll", hidden: true }],
      },
    ];
    expect(visibleIds(resolveSiteLayouts(rows).nav)).toEqual(navIds);
    expect(
      visibleIds(resolveSiteLayouts(rows, { draft: true }).nav),
    ).not.toContain("shopAll");
  });
});
