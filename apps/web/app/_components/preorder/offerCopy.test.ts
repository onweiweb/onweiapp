import { describe, expect, it } from "vitest";
import type { PreorderPublicStatus, PreorderPublicTier } from "@onwei/core";
import { offerCopy } from "./offerCopy";

// Laps in India time: each ends at midnight IST (18:30 UTC the day before).
const tier = (
  percent: number,
  startsAt: string,
  endsAt: string,
  extra: Partial<PreorderPublicTier> = {},
): PreorderPublicTier => ({
  label: "Lap",
  percent,
  giftLabel: "Wei Box worth ₹2,500",
  insidersOnly: false,
  state: "LIVE",
  firstDay: 1,
  lastDay: 1,
  startsAt,
  endsAt,
  ...extra,
});

const tiers = [
  tier(20, "2026-12-09T18:30:00Z", "2026-12-15T18:30:00Z"),
  tier(15, "2026-12-15T18:30:00Z", "2026-12-25T18:30:00Z"),
  tier(10, "2026-12-25T18:30:00Z", "2027-01-04T18:30:00Z"),
  tier(8, "2027-01-04T18:30:00Z", "2027-01-10T18:30:00Z"),
];

const status = (liveIndex: number): PreorderPublicStatus => ({
  state: "PREORDER_OPEN",
  live: true,
  productIds: [],
  tiers,
  liveIndex,
  day: 1,
  totalDays: 32,
  endsAt: "2027-01-10T18:30:00Z",
  opensAt: null,
  expectedShipDate: null,
  insiderPercent: 5,
});

describe("offerCopy", () => {
  it("fills in the live lap: % off, gifts, when it changes and the last day", () => {
    expect(offerCopy(status(1))).toEqual({
      until: "Till 10th Jan",
      percent: "15% off",
      gifts: "exciting gifts",
      changes: "This offer changes on 25th Dec.",
    });
  });

  it("says when pre-orders close in the last lap", () => {
    expect(offerCopy(status(3))?.changes).toBe("Pre-orders close on 10th Jan.");
  });

  it("names Insiders in Insider week and leaves out gifts when there are none", () => {
    const s = status(0);
    s.tiers = [
      tier(20, tiers[0]!.startsAt, tiers[0]!.endsAt, {
        insidersOnly: true,
        giftLabel: null,
      }),
      ...tiers.slice(1),
    ];
    const copy = offerCopy(s);
    expect(copy?.percent).toBe("20% off for Insiders");
    expect(copy?.gifts).toBeNull();
  });

  it("is null when pre-orders aren't live", () => {
    expect(offerCopy(null)).toBeNull();
    expect(offerCopy({ ...status(1), live: false })).toBeNull();
  });
});
