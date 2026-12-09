// Shared readers for admin list filters. Every value comes from the page's
// query string, so each one is checked before it reaches a database query.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Trimmed, length-capped search text, or undefined when empty. */
export function filterText(
  value: string | undefined,
  max = 80,
): string | undefined {
  const text = value?.trim().slice(0, max);
  return text ? text : undefined;
}

/** The value when it is one of `options`, else undefined. */
export function filterOneOf<T extends string>(
  value: string | undefined,
  options: readonly T[],
): T | undefined {
  return options.find((option) => option === value);
}

/** A YYYY-MM-DD date that really exists, else undefined. */
export function filterDate(value: string | undefined): string | undefined {
  if (!value || !ISO_DATE.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00+05:30`);
  return Number.isNaN(date.getTime()) ? undefined : value;
}

/**
 * Prisma date condition for an inclusive range of India dates
 * (`from` 00:00 IST up to the end of `to`). Undefined when neither is set.
 */
export function istDayRange(
  from: string | undefined,
  to: string | undefined,
): { gte?: Date; lt?: Date } | undefined {
  const start = filterDate(from);
  const end = filterDate(to);
  if (!start && !end) return undefined;
  return {
    ...(start ? { gte: new Date(`${start}T00:00:00+05:30`) } : {}),
    ...(end
      ? { lt: new Date(new Date(`${end}T00:00:00+05:30`).getTime() + DAY_MS) }
      : {}),
  };
}

/** Query string from the set values only (for pager links and CSV links). */
export function filterQuery(
  values: Record<string, string | undefined | null>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
  }
  return params.toString();
}
