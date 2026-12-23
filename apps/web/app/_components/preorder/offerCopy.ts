import type { PreorderPublicStatus } from "@onwei/core";
import { formatOrdinalDate } from "@onwei/core/dates";

// The pre-order offer in words, for the product page's purple box and the
// launch pop-up (client feedback 2026-12-22: both fill themselves in from the
// laps, so nothing needs editing when a lap changes). A plain module so both
// server and client code can call it.

export interface OfferCopy {
  /** "Till 10th Jan": the last day of the whole campaign. */
  until: string | null;
  /** "15% off" (or "20% off for Insiders" in Insider week). */
  percent: string;
  /** "exciting gifts" when the lap has a gift, else null. */
  gifts: string | null;
  /** "This offer changes on 25th Dec." or, in the last lap, when it closes. */
  changes: string;
}

/** The last day before `endsAt` (endsAt is the moment the next part starts). */
function lastDay(endsAt: string): string {
  return formatOrdinalDate(new Date(Date.parse(endsAt) - 1));
}

export function offerCopy(
  status: PreorderPublicStatus | null,
): OfferCopy | null {
  if (!status?.live) return null;
  const live = status.tiers[status.liveIndex];
  if (!live) return null;
  const isLast = status.liveIndex === status.tiers.length - 1;
  const end = status.endsAt ?? status.tiers[status.tiers.length - 1]?.endsAt;
  return {
    until: end ? `Till ${lastDay(end)}` : null,
    percent: `${live.percent}% off${live.insidersOnly ? " for Insiders" : ""}`,
    gifts: live.giftLabel?.trim() ? "exciting gifts" : null,
    changes: isLast
      ? `Pre-orders close on ${lastDay(live.endsAt)}.`
      : `This offer changes on ${lastDay(live.endsAt)}.`,
  };
}
