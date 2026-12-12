// Shopper-facing dates with ordinal days, "10th Dec" and "10th-15th Dec"
// (owner, 2026-12-12), in India time. Browser-safe (no database), shared with
// the storefront through "@onwei/core/dates".

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 23rd, 31st. */
export function ordinal(day: number): string {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) return `${day}th`;
  const last = day % 10;
  if (last === 1) return `${day}st`;
  if (last === 2) return `${day}nd`;
  if (last === 3) return `${day}rd`;
  return `${day}th`;
}

const formats = new Map<string, Intl.DateTimeFormat>();
function parts(
  date: Date,
  month: "short" | "long",
): { day: number; month: string; year: string } {
  let format = formats.get(month);
  if (!format) {
    format = new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month,
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
    formats.set(month, format);
  }
  const all = format.formatToParts(date);
  const get = (type: string) => all.find((p) => p.type === type)?.value ?? "";
  return { day: Number(get("day")), month: get("month"), year: get("year") };
}

/** "16th Dec", or "16th December 2026" with `month: "long", withYear`. */
export function formatOrdinalDate(
  value: Date | string,
  options: { month?: "short" | "long"; withYear?: boolean } = {},
): string {
  const p = parts(new Date(value), options.month ?? "short");
  return `${ordinal(p.day)} ${p.month}${options.withYear ? ` ${p.year}` : ""}`;
}

/** "10th-15th Dec", "28th Dec-2nd Jan", or one day, "16th Dec". */
export function formatOrdinalRange(
  first: Date | string,
  last: Date | string,
): string {
  const a = parts(new Date(first), "short");
  const b = parts(new Date(last), "short");
  if (a.day === b.day && a.month === b.month)
    return `${ordinal(a.day)} ${a.month}`;
  if (a.month === b.month)
    return `${ordinal(a.day)}-${ordinal(b.day)} ${a.month}`;
  return `${ordinal(a.day)} ${a.month}-${ordinal(b.day)} ${b.month}`;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Working days between a pre-order shipping and an in-stock order leaving the
 * warehouse once the campaign's ship date has passed (Refunds page: "usually
 * dispatched within 2 working days").
 */
export const SHIP_WORKING_DAYS = 2;

/**
 * The ship date shoppers see for a pre-order (owner, 2026-12-12). Before the
 * campaign's ship date, that date. Once it has passed, stock is in and orders
 * go out straight away, so it's today plus 2 working days (Sundays skipped,
 * India time) instead of a date already in the past. Staff tools keep the
 * campaign's own date.
 */
export function shopperShipDate(
  expected: Date | string | null | undefined,
  now: Date = new Date(),
): Date | null {
  if (!expected) return null;
  const date = new Date(expected);
  if (date.getTime() > now.getTime()) return date;
  // Start of today in India time, as a UTC instant.
  const istNow = now.getTime() + IST_OFFSET_MS;
  let day = istNow - (istNow % DAY_MS);
  let added = 0;
  while (added < SHIP_WORKING_DAYS) {
    day += DAY_MS;
    if (new Date(day).getUTCDay() !== 0) added++;
  }
  return new Date(day - IST_OFFSET_MS);
}
