import { describe, expect, it } from "vitest";
import {
  SITE_TEXT_PAGES,
  SITE_TEXT_SLOTS,
  checkSiteText,
  fillSiteText,
  resolveSiteText,
  type SiteTextSlot,
} from "./siteTextSlots";

const SLOTS = SITE_TEXT_SLOTS as readonly SiteTextSlot[];

describe("site text spots", () => {
  it("has unique keys, a known tab, and originals that fit their own limits", () => {
    const keys = SLOTS.map((slot) => slot.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const slot of SLOTS) {
      expect(SITE_TEXT_PAGES).toContain(slot.page);
      expect(slot.default.length).toBeLessThanOrEqual(slot.maxLength);
      if (!slot.multiline) expect(slot.default).not.toContain("\n");
      for (const token of slot.tokens ?? []) {
        expect(slot.default).toContain(token);
      }
      // House rule: no long dashes in our own copy.
      expect(slot.default).not.toContain(String.fromCharCode(0x2014));
    }
  });

  it("every editable original passes its own check unchanged", () => {
    for (const slot of SLOTS.filter((s) => !s.locked)) {
      expect(checkSiteText(slot.key, slot.default)).toEqual({
        ok: true,
        value: slot.default,
      });
    }
  });
});

describe("resolveSiteText", () => {
  it("shows the originals when nothing is saved", () => {
    const text = resolveSiteText([]);
    expect(text["nav.shopAll"]).toBe("Shop All");
    expect(text["footer.newsletter.title"]).toBe("Stay in\nthe loop");
  });

  it("shows live words to shoppers and drafts only in preview", () => {
    const rows = [
      { key: "nav.shopAll", value: "Shop", draft: "Everything" },
      { key: "nav.pilates", value: null, draft: "Mats" },
    ];
    const live = resolveSiteText(rows);
    expect(live["nav.shopAll"]).toBe("Shop");
    expect(live["nav.pilates"]).toBe("Pilates");
    const preview = resolveSiteText(rows, { draft: true });
    expect(preview["nav.shopAll"]).toBe("Everything");
    expect(preview["nav.pilates"]).toBe("Mats");
  });

  it("ignores saved words for locked spots and unknown keys", () => {
    const text = resolveSiteText([
      { key: "home.about.headline", value: "Changed", draft: null },
      { key: "gone.spot", value: "x", draft: null },
    ]);
    expect(text["home.about.headline"]).toContain("Built to move");
    expect("gone.spot" in text).toBe(false);
  });
});

describe("checkSiteText", () => {
  it("tidies spaces and line breaks", () => {
    expect(checkSiteText("nav.shopAll", "  Shop \n  all ")).toEqual({
      ok: true,
      value: "Shop all",
    });
    expect(
      checkSiteText("footer.newsletter.title", " Stay \r\n\n\n\n here "),
    ).toEqual({ ok: true, value: "Stay\n\nhere" });
  });

  it("refuses empty, too long, missing blanks, locked and unknown spots", () => {
    expect(checkSiteText("nav.shopAll", "  ")).toMatchObject({ ok: false });
    expect(checkSiteText("nav.shopAll", "x".repeat(21))).toMatchObject({
      ok: false,
      error: expect.stringContaining("too long"),
    });
    expect(
      checkSiteText("header.strip.freeOver", "Free shipping over a lot"),
    ).toMatchObject({ ok: false, error: expect.stringContaining("{amount}") });
    expect(checkSiteText("home.about.headline", "Hi")).toMatchObject({
      ok: false,
    });
    expect(checkSiteText("nope", "Hi")).toMatchObject({ ok: false });
  });
});

describe("fillSiteText", () => {
  it("fills known blanks and leaves others", () => {
    expect(
      fillSiteText("Free over {amount} {other}", { amount: "₹1,999" }),
    ).toBe("Free over ₹1,999 {other}");
  });
});
