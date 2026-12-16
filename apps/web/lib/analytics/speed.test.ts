import { describe, expect, it } from "vitest";
import { inAppBrowser, busyBetween, navigationTiming } from "./speed";

describe("inAppBrowser", () => {
  it("names Instagram, Facebook and other apps' built-in browsers", () => {
    expect(
      inAppBrowser(
        "Mozilla/5.0 (Linux; Android 14; SM-A146B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 358.0.0.39.83 Android",
      ),
    ).toBe("instagram");
    expect(
      inAppBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]",
      ),
    ).toBe("facebook");
    expect(
      inAppBrowser(
        "Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36",
      ),
    ).toBe("webview");
  });

  it("says none for normal browsers", () => {
    expect(
      inAppBrowser(
        "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
      ),
    ).toBe("none");
    expect(
      inAppBrowser(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1",
      ),
    ).toBe("none");
  });
});

describe("navigationTiming", () => {
  it("finds the page's data request and when it arrived", () => {
    const at = performance.now();
    const fake = [
      {
        name: `${window.location.origin}/product/mat?_rsc=abc`,
        startTime: at + 5,
        responseEnd: at + 2405,
      },
    ];
    const original = performance.getEntriesByType.bind(performance);
    performance.getEntriesByType = ((type: string) =>
      type === "resource" ? fake : original(type)) as never;
    try {
      expect(navigationTiming(at, "/product/mat")).toMatchObject({
        dataMs: 2405,
        prefetched: false,
      });
      // No request for that page: it came from the prefetch cache.
      expect(navigationTiming(at, "/product/other")).toMatchObject({
        dataMs: null,
        prefetched: true,
      });
    } finally {
      performance.getEntriesByType = original;
    }
  });

  it("counts no blocked time when no long tasks were seen", () => {
    expect(busyBetween(0, 10_000)).toBe(0);
  });
});
