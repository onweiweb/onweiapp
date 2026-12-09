// Browser-safe product page helpers (no database): feature chips, the
// "point" format of Who it's for and Care, bulleted descriptions and the
// standard spec rows. Client components import this through
// "@onwei/core/product-page".

/** Icons a feature chip can use. The storefront draws each one. */
export const FEATURE_CHIP_ICONS = [
  { id: "layers", label: "Layers (material, build)" },
  { id: "shield", label: "Shield (approved, protection)" },
  { id: "trophy", label: "Trophy (performance, tournament)" },
  { id: "hand", label: "Hand (grip, comfort)" },
  { id: "target", label: "Target (control, sweet spot)" },
  { id: "zap", label: "Lightning (power, speed)" },
  { id: "feather", label: "Feather (light weight)" },
  { id: "spark", label: "Spark (new, special)" },
  { id: "droplet", label: "Drop (sweat, wet grip)" },
  { id: "flat", label: "Flat line (lies flat, no curl)" },
  { id: "cushion", label: "Cushion (soft, joints)" },
  { id: "grip", label: "Dots (floor grip, base)" },
] as const;
export type FeatureChipIcon = (typeof FEATURE_CHIP_ICONS)[number]["id"];

export interface FeatureChip {
  icon: FeatureChipIcon;
  /** Bold line, e.g. "T700". */
  title: string;
  /** Small line, e.g. "Japanese Raw Carbon Fibre". May be empty. */
  text: string;
}

export const MAX_FEATURE_CHIPS = 3;
const CHIP_TITLE_MAX = 40;
const CHIP_TEXT_MAX = 40;

const ICON_IDS = FEATURE_CHIP_ICONS.map((i) => i.id) as readonly string[];

/** The saved chips, defensively read from the Json column. */
export function mapFeatureChips(value: unknown): FeatureChip[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (c): c is FeatureChip =>
        typeof c === "object" &&
        c !== null &&
        ICON_IDS.includes((c as FeatureChip).icon) &&
        typeof (c as FeatureChip).title === "string" &&
        typeof (c as FeatureChip).text === "string",
    )
    .slice(0, MAX_FEATURE_CHIPS);
}

/** Checks chips from the admin form; explains a problem in plain words. */
export function validateFeatureChips(
  value: unknown,
): { ok: true; chips: FeatureChip[] } | { ok: false; error: string } {
  if (!Array.isArray(value))
    return { ok: false, error: "Chips must be a list." };
  if (value.length > MAX_FEATURE_CHIPS)
    return {
      ok: false,
      error: `Use up to ${MAX_FEATURE_CHIPS} feature chips.`,
    };
  const chips: FeatureChip[] = [];
  for (const raw of value as Partial<FeatureChip>[]) {
    const title = (raw?.title ?? "").trim();
    const text = (raw?.text ?? "").trim();
    if (!title && !text) continue;
    if (!ICON_IDS.includes(raw?.icon ?? ""))
      return { ok: false, error: "Pick an icon for each feature chip." };
    if (!title)
      return { ok: false, error: "Each feature chip needs a bold line." };
    if (title.length > CHIP_TITLE_MAX)
      return {
        ok: false,
        error: `Keep a chip's bold line under ${CHIP_TITLE_MAX} characters.`,
      };
    if (text.length > CHIP_TEXT_MAX)
      return {
        ok: false,
        error: `Keep a chip's small line under ${CHIP_TEXT_MAX} characters.`,
      };
    chips.push({ icon: raw.icon as FeatureChipIcon, title, text });
  }
  return { ok: true, chips };
}

/**
 * Who it's for and Care are written as points: a short heading on its own
 * line, the text under it, an empty line between points. A long first line
 * (a sentence) is not a heading. Lines inside a body can carry their own
 * bold lead, see splitLead.
 */
export function splitPoints(
  text: string | null | undefined,
): { heading: string | null; body: string }[] {
  if (!text?.trim()) return [];
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const [first, ...rest] = block.split("\n");
      const line = first!.trim();
      // A heading is a short line of its own, not a sentence.
      const isHeading =
        rest.length > 0 &&
        line.length <= 40 &&
        !/[.:]$/.test(line) &&
        splitLead(line).lead === null;
      return isHeading
        ? { heading: line, body: rest.join("\n").trim() }
        : { heading: null, body: block };
    });
}

/** True when a line starts with a typed bullet marker (•, - or *). */
export function hasBulletMarker(line: string): boolean {
  return /^\s*[-•*]\s/.test(line);
}

/** The description as bullet points: one per line, markers stripped. */
export function descriptionBullets(text: string | null | undefined): string[] {
  if (!text?.trim()) return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
}

/** The spec rows every mat should have, in this order. */
export const MAT_SPEC_LABELS = [
  "Top surface",
  "Base",
  "Cell structure",
  "Construction",
  "Thickness",
  "Size (L × W)",
  "Weight",
  "Lies flat",
  "Warranty",
  "In the box",
] as const;

/** The spec rows every paddle should have, in this order. */
export const STANDARD_SPEC_LABELS = [
  "Face material",
  "Core material",
  "Thickness",
  "Handle length",
  "Construction",
  "Weight",
  "Dimensions",
  "Warranty",
  "In the box",
] as const;

/**
 * Splits a leading heading off a line, so it can be shown in bold:
 * "Grippy top- A woven top" (hyphen right after a word, then a space) or
 * "Care: Wipe after use" (up to four words before the colon, no comma).
 * Anything else comes back with no heading.
 */
export function splitLead(
  line: string,
  /** Bullets written as "• Short lead. The rest" (paddle sheet): a short
   * first sentence (up to 8 words) is the lead too. */
  sentenceLead = false,
): { lead: string | null; rest: string } {
  const text = line.replace(/^\s*[-•*]\s*/, "").trim();
  const dash = /^(.{2,60}?\S)- (.+)$/.exec(text);
  if (dash) return { lead: dash[1]!.trim(), rest: dash[2]!.trim() };
  const colon = /^([^:,]{2,40}): (.+)$/.exec(text);
  if (colon && colon[1]!.trim().split(/\s+/).length <= 4)
    return { lead: colon[1]!.trim(), rest: colon[2]!.trim() };
  if (sentenceLead) {
    const sentence = /^([^.!?]{2,70}[.!?]) ([A-Z0-9].*)$/.exec(text);
    if (sentence && sentence[1]!.trim().split(/\s+/).length <= 8)
      return { lead: sentence[1]!.trim(), rest: sentence[2]!.trim() };
  }
  return { lead: null, rest: text };
}

export interface RatingBar {
  label: string;
  /** 0 to 100. */
  value: number;
}
export const MAX_RATINGS = 4;

/** Score bars saved on a product, read defensively from the Json column. */
export function mapRatings(value: unknown): RatingBar[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (r): r is RatingBar =>
        typeof r === "object" &&
        r !== null &&
        typeof (r as RatingBar).label === "string" &&
        (r as RatingBar).label.trim() !== "" &&
        typeof (r as RatingBar).value === "number",
    )
    .map((r) => ({
      label: r.label.trim(),
      value: Math.max(0, Math.min(100, Math.round(r.value))),
    }))
    .slice(0, MAX_RATINGS);
}

/** Checks score bars from the admin form; explains a problem in plain words. */
export function validateRatings(
  value: unknown,
): { ok: true; ratings: RatingBar[] } | { ok: false; error: string } {
  if (!Array.isArray(value))
    return { ok: false, error: "Score bars must be a list." };
  const ratings: RatingBar[] = [];
  for (const raw of value as { label?: unknown; value?: unknown }[]) {
    const label = typeof raw?.label === "string" ? raw.label.trim() : "";
    const hasValue =
      raw?.value !== null && raw?.value !== undefined && raw?.value !== "";
    if (!label && !hasValue) continue;
    if (!label) return { ok: false, error: "Each score bar needs a name." };
    const n = Number(raw.value);
    if (!hasValue || !Number.isFinite(n) || n < 0 || n > 100)
      return {
        ok: false,
        error: `Give "${label}" a score from 0 to 100.`,
      };
    ratings.push({ label, value: Math.round(n) });
  }
  if (ratings.length > MAX_RATINGS)
    return { ok: false, error: `Use up to ${MAX_RATINGS} score bars.` };
  return { ok: true, ratings };
}

/** Comparison table rows saved on a product ([{ label, value }]). */
export function mapCompareRows(
  value: unknown,
): { label: string; value: string }[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (r): r is { label: string; value: string } =>
        typeof r === "object" &&
        r !== null &&
        typeof (r as { label: unknown }).label === "string" &&
        typeof (r as { value: unknown }).value === "string",
    )
    .map((r) => ({ label: r.label.trim(), value: r.value.trim() }))
    .filter((r) => r.label && r.value);
}

/** The pre-order line under the buttons when a product has none of its own. */
export function defaultPreorderNote(shipDate: Date | null): string {
  if (!shipDate)
    return "Good things are on their wei. Your order is being made with care, and we'll keep you posted at every step.";
  const day = shipDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  return `Good things are on their wei. Your order is being made with care, just for you. Deliveries begin after ${day}, and we'll keep you posted at every step.`;
}
