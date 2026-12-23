// Close matches for the header search (client feedback 2026-12-22): when no
// product has every word, look again ignoring spaces and hyphens ("pop ti",
// "popti" and "Pop-Ti" are the same) and allowing a small typo ("pickelball").
// Plain functions, no database, so they are easy to test.

/** Lowercase letters and digits only: "Reset Pop-Ti" becomes "resetpopti". */
export function compactText(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Words of a text, lowercased, letters and digits only. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * Edits (add, remove, change a letter, or swap two letters side by side)
 * needed to turn `a` into `b`. Stops early past `max` and returns max + 1.
 */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    rows.push(
      Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : 0)),
    );
    rows[i]![0] = i;
  }
  for (let i = 1; i <= a.length; i++) {
    let best = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(
        rows[i - 1]![j]! + 1,
        rows[i]![j - 1]! + 1,
        rows[i - 1]![j - 1]! + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, rows[i - 2]![j - 2]! + 1);
      }
      rows[i]![j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
  }
  return rows[a.length]![b.length]!;
}

/** Typos allowed in a search word: none up to 3 letters, 1 up to 6, else 2. */
export function typosAllowed(word: string): number {
  if (word.length <= 3) return 0;
  if (word.length <= 6) return 1;
  return 2;
}

/**
 * How well one search word fits a text: 3 if it appears as is (spaces and
 * hyphens ignored), 2 within the typos allowed for a whole word, 1 within
 * them for part of the text (the start of "pickleball" in "pickelbal"), 0 not
 * at all.
 */
export function wordFit(word: string, text: string): number {
  const w = compactText(word);
  const compact = compactText(text);
  if (!w || !compact) return 0;
  if (compact.includes(w)) return 3;
  const max = typosAllowed(w);
  if (max === 0) return 0;
  if (words(text).some((t) => editDistance(w, t, max) <= max)) return 2;
  // Any stretch of the text about as long as the word ("poptie" in
  // "resetpopti").
  for (let len = w.length - max; len <= w.length + max; len++) {
    if (len < 2) continue;
    for (let start = 0; start + len <= compact.length; start++) {
      if (editDistance(w, compact.slice(start, start + len), max) <= max) {
        return 1;
      }
    }
  }
  return 0;
}

export interface CloseMatchFields {
  name: string;
  /** Title line, category name, tags: count half as much as the name. */
  other: string[];
}

/**
 * A product's close-match score for a search, 0 when it doesn't fit. The
 * whole search squeezed together ("pop ti" to "popti") inside the name is
 * the strongest fit; otherwise every word has to fit the name or another
 * field.
 */
export function closeMatchScore(
  query: string,
  { name, other }: CloseMatchFields,
): number {
  const whole = compactText(query);
  if (whole.length < 2) return 0;
  if (compactText(name).includes(whole)) return 100;
  const terms = words(query).filter((w) => w.length >= 2);
  if (terms.length === 0) return 0;
  let score = 0;
  for (const term of terms) {
    const inName = wordFit(term, name) * 2;
    const inOther = Math.max(0, ...other.map((o) => wordFit(term, o)));
    const fit = Math.max(inName, inOther);
    if (fit === 0) return 0;
    score += fit;
  }
  return score;
}
