import { describe, expect, it } from "vitest";
import { cleanVariantLabel, variantLabelOf } from "./variantLabel";

describe("variant labels", () => {
  it("drops placeholder values like NA", () => {
    expect(cleanVariantLabel("NA / NA")).toBe("");
    expect(cleanVariantLabel("M / n/a")).toBe("M");
    expect(cleanVariantLabel("None / Navy")).toBe("Navy");
    expect(cleanVariantLabel(null)).toBe("");
  });

  it("keeps real sizes and colours", () => {
    expect(cleanVariantLabel("M / Navy")).toBe("M / Navy");
  });

  it("skips placeholders when building from attributes", () => {
    expect(variantLabelOf({ size: "NA", color: "Navy" })).toBe("Navy");
  });
});
