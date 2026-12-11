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
    markAnalyticsReady();
    expect(capture).toHaveBeenCalledWith("scroll_depth", { depth: 25 });
    track("scroll_depth", { depth: 50 });
    expect(capture).toHaveBeenCalledTimes(2);
  });

  it("keeps at most 20 early events", async () => {
    const { track, markAnalyticsReady } = await import("./track");
    for (let i = 0; i < 30; i++) track("scroll_depth", { depth: 25 });
    markAnalyticsReady();
    expect(capture).toHaveBeenCalledTimes(20);
  });
});
