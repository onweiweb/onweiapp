import { describe, expect, it } from "vitest";
import { searchTerms } from "./searchProducts";
import {
  defaultPreorderNote,
  descriptionBullets,
  mapCompareRows,
  mapFeatureChips,
  mapRatings,
  splitLead,
  splitPoints,
  validateFeatureChips,
  validateRatings,
} from "./productPageText";

describe("feature chips", () => {
  it("keeps up to three valid chips and skips empty rows", () => {
    const result = validateFeatureChips([
      { icon: "layers", title: " T700 ", text: "Japanese Raw Carbon Fibre" },
      { icon: "shield", title: "", text: "" },
      { icon: "shield", title: "USAPA", text: "Approved" },
    ]);
    expect(result).toEqual({
      ok: true,
      chips: [
        { icon: "layers", title: "T700", text: "Japanese Raw Carbon Fibre" },
        { icon: "shield", title: "USAPA", text: "Approved" },
      ],
    });
  });

  it("explains a missing icon, a missing title and too many chips", () => {
    expect(
      validateFeatureChips([{ icon: "nope", title: "A", text: "" }]),
    ).toMatchObject({ ok: false });
    expect(
      validateFeatureChips([{ icon: "zap", title: "", text: "x" }]),
    ).toMatchObject({ ok: false });
    const four = Array.from({ length: 4 }, () => ({
      icon: "zap",
      title: "A",
      text: "",
    }));
    expect(validateFeatureChips(four)).toMatchObject({ ok: false });
  });

  it("reads saved chips defensively", () => {
    expect(mapFeatureChips(null)).toEqual([]);
    expect(mapFeatureChips([{ icon: "bad", title: "x", text: "y" }])).toEqual(
      [],
    );
  });
});

describe("points and bullets", () => {
  it("splits headed points by empty lines", () => {
    expect(
      splitPoints(
        "Playing style - All court\nYou play the kitchen.\n\nJust one line.",
      ),
    ).toEqual([
      { heading: "Playing style - All court", body: "You play the kitchen." },
      { heading: null, body: "Just one line." },
    ]);
    expect(splitPoints("  ")).toEqual([]);
  });

  it("makes one bullet per line and drops typed markers", () => {
    expect(
      descriptionBullets("- Bigger sweet spot\n\n• Arm comfort\nMore control"),
    ).toEqual(["Bigger sweet spot", "Arm comfort", "More control"]);
  });
});

describe("mat sheet text", () => {
  it("bolds a lead written with an attached dash or a short colon label", () => {
    expect(splitLead("Grippy top -A woven top")).toEqual({
      lead: null,
      rest: "Grippy top -A woven top",
    });
    expect(splitLead("No wandering, no curling- A rubber base")).toEqual({
      lead: "No wandering, no curling",
      rest: "A rubber base",
    });
    expect(splitLead("Not for you if: You sweat buckets")).toEqual({
      lead: "Not for you if",
      rest: "You sweat buckets",
    });
    // A sentence with a colon is not a lead.
    expect(
      splitLead("You work out most days: home workouts, Pilates").lead,
    ).toBeNull();
    // A short first sentence is a lead only in typed bullets.
    expect(
      splitLead("• Pop without the sting. The PP honeycomb core", true),
    ).toEqual({
      lead: "Pop without the sting.",
      rest: "The PP honeycomb core",
    });
    expect(splitLead("Pop without the sting. The PP core").lead).toBeNull();
    expect(
      splitLead("• At 1.6 kg, it rolls up and goes anywhere today.", true).lead,
    ).toBeNull();
    // A hyphenated word is not a lead.
    expect(splitLead("The sweaty-session bestie").lead).toBeNull();
  });

  it("keeps a long first line in the body instead of making it a heading", () => {
    const text =
      "You work out most days: home workouts and more.\nWorkout Type: All-rounder.";
    expect(splitPoints(text)).toEqual([{ heading: null, body: text }]);
  });

  it("checks score bars and reads them back clamped", () => {
    expect(
      validateRatings([
        { label: "Surface grip", value: 80 },
        { label: "", value: "" },
      ]),
    ).toEqual({ ok: true, ratings: [{ label: "Surface grip", value: 80 }] });
    expect(validateRatings([{ label: "Cushion", value: 120 }])).toMatchObject({
      ok: false,
    });
    expect(validateRatings([{ label: "", value: 50 }])).toMatchObject({
      ok: false,
    });
    expect(mapRatings([{ label: "Grip", value: 140 }, { label: 3 }])).toEqual([
      { label: "Grip", value: 100 },
    ]);
  });

  it("reads comparison rows and builds the default pre-order line", () => {
    expect(
      mapCompareRows([
        { label: "Feel", value: "Soft" },
        { label: "Empty", value: " " },
        null,
      ]),
    ).toEqual([{ label: "Feel", value: "Soft" }]);
    expect(
      defaultPreorderNote(new Date("2027-01-07T00:00:00+05:30")),
    ).toContain("after 7th January 2027");
  });
});

describe("search words", () => {
  it("splits, lowercases, drops one-letter words and repeats", () => {
    expect(searchTerms("Yoga  MAT, mat a 6mm!")).toEqual([
      "yoga",
      "mat",
      "6mm",
    ]);
    expect(searchTerms("  ")).toEqual([]);
  });
});
