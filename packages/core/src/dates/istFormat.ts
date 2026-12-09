// Dates shown to staff are India dates. The servers run in UTC, so a plain
// toLocaleDateString() puts a 12:30 AM signup on the previous day.

const DATE = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

const DATE_TIME = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

const IST_OFFSET_MS = 330 * 60_000;

/** "9 Dec 2026", in India time. */
export function formatIstDate(value: Date): string {
  return DATE.format(value);
}

/** "9 Dec 2026, 12:32 am", in India time. */
export function formatIstDateTime(value: Date): string {
  return DATE_TIME.format(value);
}

/** "2026-12-09 00:32", India time, for spreadsheets (sorts as text). */
export function istSheetDateTime(value: Date): string {
  return new Date(value.getTime() + IST_OFFSET_MS)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
}
