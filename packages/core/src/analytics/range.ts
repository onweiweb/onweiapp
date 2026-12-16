// The time window an analytics report covers (owner, 2026-12-16: the client
// wants single days too). Either the last N days up to now, or one calendar
// day in India time (midnight to midnight IST).

export type AnalyticsRangeDays = 7 | 30 | 90;

export interface AnalyticsRange {
  days: AnalyticsRangeDays;
  /** One day, "2026-12-16" (India time). Wins over `days` when set. */
  day?: string | null;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** How far back a single day can be picked (PostHog keeps about a year). */
export const OLDEST_DAY_BACK = 365;

/** Today's date in India, "YYYY-MM-DD". */
export function istDate(now: Date = new Date(), daysBack = 0): string {
  return new Date(now.getTime() + IST_OFFSET_MS - daysBack * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/**
 * A day from a link, or null when it isn't a real date, is in the future,
 * or is older than a year.
 */
export function parseAnalyticsDay(
  value: string | null | undefined,
  now: Date = new Date(),
): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const start = Date.parse(`${value}T00:00:00+05:30`);
  if (!Number.isFinite(start)) return null;
  // "2026-02-31" parses to March: refuse it.
  if (istDate(new Date(start)) !== value) return null;
  if (value > istDate(now)) return null;
  if (value < istDate(now, OLDEST_DAY_BACK)) return null;
  return value;
}

/** Start (inclusive) and end (exclusive) of the window. */
export function rangeWindow(
  range: AnalyticsRange,
  now: Date = new Date(),
): { from: Date; to: Date } {
  if (range.day) {
    const from = new Date(Date.parse(`${range.day}T00:00:00+05:30`));
    return { from, to: new Date(from.getTime() + DAY_MS) };
  }
  // A minute ahead so events stamped a moment after "now" still count.
  return {
    from: new Date(now.getTime() - range.days * DAY_MS),
    to: new Date(now.getTime() + 60_000),
  };
}

/** "YYYY-MM-DD HH:MM:SS" in UTC, the form PostHog's toDateTime reads. */
export function hogqlTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}
