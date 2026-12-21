import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.fn();
const metaTrack = vi.fn();
vi.mock("../../../lib/analytics/track", () => ({
  track: (...args: unknown[]) => track(...args),
}));
vi.mock("../../../lib/analytics/metaPixel", () => ({
  metaTrack: (...args: unknown[]) => metaTrack(...args),
}));
vi.mock("../../../lib/analytics/consent", () => ({ adsAllowed: () => true }));

import { PurchaseBeacon } from "./PurchaseBeacon";

const show = (orderNumber: string) =>
  render(
    <PurchaseBeacon
      orderNumber={orderNumber}
      eventId={`purchase-${orderNumber}`}
      total={187900}
      paymentMethod="RAZORPAY"
      metaParams={{}}
    />,
  );

describe("PurchaseBeacon", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    });
    track.mockReset();
    metaTrack.mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reports an order once on this device, in any tab", () => {
    show("ONW1");
    vi.advanceTimersByTime(1000);
    cleanup();
    show("ONW1");
    vi.advanceTimersByTime(1000);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("purchase_completed", {
      order_number: "ONW1",
      payment_method: "RAZORPAY",
      total: 187900,
    });
    expect(metaTrack).toHaveBeenCalledTimes(1);

    cleanup();
    show("ONW2");
    vi.advanceTimersByTime(1000);
    expect(track).toHaveBeenCalledTimes(2);
  });
});
