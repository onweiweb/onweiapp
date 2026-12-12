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
