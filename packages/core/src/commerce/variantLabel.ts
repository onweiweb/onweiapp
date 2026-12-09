import { mapAttributes } from "../catalog/mapProduct";

// Values staff use for "no size / no colour" (e.g. a gift box set to
// "NA / NA"). Never shown to anyone (owner, 2026-12-10).
const PLACEHOLDER = /^(n\/?a|none|nil|-+|\.+|null|undefined)$/i;

function keep(part: string): boolean {
  const value = part.trim();
  return value.length > 0 && !PLACEHOLDER.test(value);
}

/** "M / Navy" from a variant's attributes, without placeholder values. */
export function variantLabelOf(attributes: unknown): string {
  return Object.values(mapAttributes(attributes)).filter(keep).join(" / ");
}

/**
 * Cleans a stored label (order lines keep the label from when they were
 * bought, so old ones can still say "NA / NA"). Empty when nothing is left.
 */
export function cleanVariantLabel(label: string | null | undefined): string {
  return (label ?? "")
    .split(/\s+\/\s+/)
    .map((part) => part.trim())
    .filter(keep)
    .join(" / ");
}
