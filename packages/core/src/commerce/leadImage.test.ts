import { describe, expect, it } from "vitest";
import { leadImageUrl } from "./leadImage";

const photo = (url: string, isPlaceholder = false) => ({ url, isPlaceholder });

describe("leadImageUrl", () => {
  it("uses the variant's own photo first", () => {
    expect(
      leadImageUrl({
        images: [photo("variant.jpg")],
        product: { images: [photo("product.jpg")] },
      }),
    ).toBe("variant.jpg");
  });

  it("falls back to the product photo, as for a gift box", () => {
    expect(
      leadImageUrl({ images: [], product: { images: [photo("box.jpg")] } }),
    ).toBe("box.jpg");
  });

  it("skips placeholder rows and gives null with no real photo", () => {
    expect(
      leadImageUrl({
        images: [photo("ph.jpg", true)],
        product: { images: [photo("ph2.jpg", true)] },
      }),
    ).toBeNull();
  });
});
