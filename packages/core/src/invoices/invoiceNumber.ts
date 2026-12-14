/**
 * Invoice numbers: PREFIX/YYYY/NNNNN, e.g. ONW/2627/00001 for the first
 * invoice of the 2026-27 financial year (April to March, India time). GST
 * allows up to 16 characters, unique within the financial year.
 */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MAX_LENGTH = 16;

/** "2026-27" for any moment from 1 April 2026 to 31 March 2027 (IST). */
export function fiscalYearOf(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** Upper-case letters and digits only, at most 6. Falls back when empty. */
export function cleanInvoicePrefix(
  value: string | null | undefined,
  fallback: string,
): string {
  const clean = (value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  return clean || fallback;
}

export function formatInvoiceNumber(
  prefix: string,
  fiscalYear: string,
  sequence: number,
): string {
  const year = `${fiscalYear.slice(2, 4)}${fiscalYear.slice(5, 7)}`;
  const serial = String(sequence).padStart(5, "0");
  // Long prefixes are cut so the number always fits GST's 16 characters.
  const room = MAX_LENGTH - year.length - serial.length - 2;
  return `${prefix.slice(0, Math.max(1, room))}/${year}/${serial}`;
}
