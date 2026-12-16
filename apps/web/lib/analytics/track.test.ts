import { beforeEach, describe, expect, it, vi } from "vitest";

const capture = vi.fn();
vi.mock("posthog-js", () => ({ default: { capture } }));

describe("track", () => {
  beforeEach(() => {
    vi.resetModules();
    capture.mockReset();
  });

  it("holds events sent before analytics is ready, then sends them", async () => {
    const { track, markAnalyticsReady } = await import("./track");
    track("scroll_depth", { depth: 25 });
    expect(capture).not.toHaveBeenCalled();
    markAnalyticsReady({ capture } as never);
    expect(capture).toHaveBeenCalledWith("scroll_depth", { depth: 25 });
    track("scroll_depth", { depth: 50 });
    expect(capture).toHaveBeenCalledTimes(2);
  });

  it("keeps at most 20 early events", async () => {
    const { track, markAnalyticsReady } = await import("./track");
    for (let i = 0; i < 30; i++) track("scroll_depth", { depth: 25 });
    markAnalyticsReady({ capture } as never);
    expect(capture).toHaveBeenCalledTimes(20);
  });

  it("sends a report made just before a page reload at once, as a beacon", async () => {
    const { track, markAnalyticsReady } = await import("./track");
    markAnalyticsReady({ capture } as never);
    track(
      "slow_navigation",
      {
        from_path: "/",
        to_path: "/collection/all",
        ms: 6000,
        gave_up: true,
        connection: "3g",
        data_ms: null,
        prefetched: false,
        busy_ms: 0,
      },
      { beforeUnload: true },
    );
    expect(capture).toHaveBeenCalledWith(
      "slow_navigation",
      expect.objectContaining({ gave_up: true }),
      { send_instantly: true, transport: "sendBeacon" },
    );
  });
});
