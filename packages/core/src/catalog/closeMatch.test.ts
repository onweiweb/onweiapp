import { describe, expect, it } from "vitest";
import {
  closeMatchScore,
  compactText,
  editDistance,
  typosAllowed,
  wordFit,
} from "./closeMatch";

const popTi = {
  name: "Reset Pop-Ti Pickleball Paddle",
  other: ["Pickleball", "Lightweight paddle"],
};
const mat = { name: "Reset Yoga Mat", other: ["Yoga"] };

describe("compactText", () => {
  it("drops spaces, hyphens and case", () => {
    expect(compactText("Reset Pop-Ti")).toBe("resetpopti");
    expect(compactText("  -- ")).toBe("");
  });
});

describe("editDistance", () => {
  it("counts adds, removes, changes and side-by-side swaps", () => {
    expect(editDistance("paddle", "paddle")).toBe(0);
    expect(editDistance("padle", "paddle")).toBe(1);
    expect(editDistance("paddel", "paddle")).toBe(1);
    expect(editDistance("pickelball", "pickleball")).toBe(1);
    expect(editDistance("mat", "hat")).toBe(1);
  });

  it("stops past the limit", () => {
    expect(editDistance("yoga", "pickleball", 2)).toBe(3);
  });
});

describe("typosAllowed", () => {
  it("allows none in short words, more in long ones", () => {
    expect(typosAllowed("mat")).toBe(0);
    expect(typosAllowed("paddle")).toBe(1);
    expect(typosAllowed("pickleball")).toBe(2);
  });
});

describe("wordFit", () => {
  it("finds a word with spaces and hyphens ignored", () => {
    expect(wordFit("popti", "Reset Pop-Ti")).toBe(3);
  });

  it("forgives a typo in a whole word", () => {
    expect(wordFit("padle", "Pickleball Paddle")).toBe(2);
  });

  it("forgives a typo inside joined words", () => {
    expect(wordFit("poptie", "Reset Pop-Ti")).toBe(1);
  });

  it("is strict for short words", () => {
    expect(wordFit("hat", "Yoga Mat")).toBe(0);
  });
});

describe("closeMatchScore", () => {
  it("matches the whole search with spaces and hyphens ignored", () => {
    expect(closeMatchScore("pop ti", popTi)).toBe(100);
    expect(closeMatchScore("POPTI", popTi)).toBe(100);
    expect(closeMatchScore("resetpopti", popTi)).toBe(100);
  });

  it("forgives typos when every word fits", () => {
    expect(closeMatchScore("pickelball padle", popTi)).toBeGreaterThan(0);
    expect(closeMatchScore("yoga matt", mat)).toBeGreaterThan(0);
  });

  it("needs every word to fit somewhere", () => {
    expect(closeMatchScore("yoga paddle", mat)).toBe(0);
    expect(closeMatchScore("towel", popTi)).toBe(0);
  });

  it("ranks a name fit above another field's", () => {
    const named = closeMatchScore("paddel", popTi);
    const tagged = closeMatchScore("paddel", {
      name: "Reset Grip Tape",
      other: ["paddle accessories"],
    });
    expect(named).toBeGreaterThan(tagged);
    expect(tagged).toBeGreaterThan(0);
  });

  it("ignores empty searches", () => {
    expect(closeMatchScore(" - ", popTi)).toBe(0);
  });
});
