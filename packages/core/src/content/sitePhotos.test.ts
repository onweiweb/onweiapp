import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SITE_PHOTO_SLOTS, resolveSitePhotos } from "./sitePhotos";

const WEB_PUBLIC = join(__dirname, "../../../../apps/web/public");

describe("site photo spots", () => {
  it("has unique keys and an original file for every spot", () => {
    const keys = SITE_PHOTO_SLOTS.map((slot) => slot.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const slot of SITE_PHOTO_SLOTS) {
      expect(existsSync(join(WEB_PUBLIC, slot.defaultSrc))).toBe(true);
    }
  });

  it("shows the originals when nothing was uploaded", () => {
    const photos = resolveSitePhotos([]);
    expect(photos["home.hero.pickleball"]).toEqual({
      src: "/images/hero/pickleball-paddle-court.jpg",
      mobileSrc: "/images/hero/pickleball-paddle-court.jpg",
      alt: "An Onwei paddle and two balls on a pickleball court",
      focus: "CENTER",
      replaced: false,
    });
    expect(photos["story.sakshi"].focus).toBe("TOP");
  });

  it("uses an upload, its phone photo and description", () => {
    const photos = resolveSitePhotos([
      {
        slot: "home.video",
        imageUrl: "https://blob.example/wide.webp",
        mobileImageUrl: "https://blob.example/tall.webp",
        altText: null,
        focus: "BOTTOM",
      },
    ]);
    expect(photos["home.video"]).toEqual({
      src: "https://blob.example/wide.webp",
      mobileSrc: "https://blob.example/tall.webp",
      alt: "Rolled yoga mat, video preview",
      focus: "BOTTOM",
      replaced: true,
    });
  });

  it("ignores a phone photo on a spot without one, and unknown spots", () => {
    const photos = resolveSitePhotos([
      {
        slot: "home.about",
        imageUrl: "https://blob.example/a.webp",
        mobileImageUrl: "https://blob.example/b.webp",
        altText: "New",
        focus: "CENTER",
      },
      {
        slot: "no.such.spot",
        imageUrl: "https://blob.example/x.webp",
        mobileImageUrl: null,
        altText: null,
        focus: "CENTER",
      },
    ]);
    expect(photos["home.about"].mobileSrc).toBe("https://blob.example/a.webp");
    expect(photos["home.about"].alt).toBe("New");
    expect("no.such.spot" in photos).toBe(false);
  });
});
