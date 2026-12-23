/**
 * Things staff can put in order or hide from admin (Website content > Site
 * text): menu links now, page sections later. Each list's ids are fixed here,
 * so a link always points where the code says (staff rename, reorder or hide
 * it, they can't invent a link that goes nowhere).
 *
 * Pure module (no database), safe to import from browser code.
 */

export interface LayoutItem {
  id: string;
  /** Admin label. */
  label: string;
  /** Where a link goes, shown to the editor. */
  href?: string;
  /** False keeps it where it is (shown, not movable). */
  movable: boolean;
  canHide: boolean;
}

export interface LayoutList {
  key: string;
  /** Admin heading. */
  label: string;
  help?: string;
  items: readonly LayoutItem[];
}

const link = (id: string, label: string, href: string): LayoutItem => ({
  id,
  label,
  href,
  movable: true,
  canHide: true,
});

export const SITE_LAYOUTS = [
  {
    key: "nav",
    label: "Main menu",
    help: "The links in the header on computers and in the phone menu, in this order.",
    items: [
      link("shopAll", "Shop all", "/collection/all"),
      link("pickleball", "Pickleball", "/collection/pickleball"),
      link("pilates", "Pilates", "/collection/pilates"),
      link("ourStory", "Our story", "/about"),
      link("insiders", "Insiders", "/insiders"),
    ],
  },
  {
    key: "footer.shop",
    label: "Footer, Shop column",
    items: [
      link("pickleball", "Pickleball", "/collection/pickleball"),
      link("pilates", "Pilates", "/collection/pilates"),
      link("bestsellers", "Bestsellers", "/collection/all"),
      link("findYourWei", "Find your wei", "/insiders"),
    ],
  },
  {
    key: "footer.about",
    label: "Footer, About column",
    items: [
      link("ourStory", "Our story", "/about"),
      link("blogs", "Blogs", "/journal"),
      link("faqs", "FAQs", "/faqs"),
      link("contact", "Contact us", "/contact"),
    ],
  },
  {
    key: "footer.policies",
    label: "Footer, Policies column",
    help: "Keep the policy links visible: the law expects shoppers to find them.",
    items: [
      link("returns", "Return policy", "/refunds"),
      link("privacy", "Privacy policy", "/privacy"),
      link("terms", "Terms and conditions", "/terms"),
      link("warranty", "Warranty", "/warranty"),
    ],
  },
] as const satisfies readonly LayoutList[];

export type SiteLayoutKey = (typeof SITE_LAYOUTS)[number]["key"];

/** What staff saved: the order, and which ones are hidden. */
export interface StoredLayoutEntry {
  id: string;
  hidden?: boolean;
}

export interface ResolvedLayoutEntry {
  id: string;
  hidden: boolean;
}

export type SiteLayoutMap = Record<SiteLayoutKey, ResolvedLayoutEntry[]>;

const LIST_BY_KEY = new Map<string, LayoutList>(
  SITE_LAYOUTS.map((list) => [list.key, list]),
);

export function findSiteLayout(key: string): LayoutList | undefined {
  return LIST_BY_KEY.get(key);
}

/** Reads a saved JSON value, ignoring anything that isn't a list of ids. */
export function parseStoredLayout(value: unknown): StoredLayoutEntry[] | null {
  if (!Array.isArray(value)) return null;
  const out: StoredLayoutEntry[] = [];
  for (const entry of value) {
    if (
      entry &&
      typeof entry === "object" &&
      typeof (entry as { id?: unknown }).id === "string"
    ) {
      out.push({
        id: (entry as { id: string }).id,
        hidden: (entry as { hidden?: unknown }).hidden === true,
      });
    }
  }
  return out;
}

/**
 * The final order. Unknown ids are dropped, repeated ids count once, items
 * missing from what was saved go back to their place in the code's order,
 * items that can't move keep their place and items that can't be hidden show.
 * So a stale or broken saved value can never lose a link or a section.
 */
export function resolveLayout(
  key: string,
  stored: readonly StoredLayoutEntry[] | null | undefined,
): ResolvedLayoutEntry[] {
  const list = findSiteLayout(key);
  if (!list) return [];
  const items = new Map(list.items.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const saved: ResolvedLayoutEntry[] = [];
  for (const entry of stored ?? []) {
    const item = items.get(entry.id);
    if (!item || seen.has(entry.id) || !item.movable) continue;
    seen.add(entry.id);
    saved.push({ id: entry.id, hidden: item.canHide && !!entry.hidden });
  }
  // Put back what's missing (and the fixed ones) at their code position:
  // right after the item that comes before them in the code's order.
  const out = [...saved];
  list.items.forEach((item, index) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    const entry = { id: item.id, hidden: false };
    if (!item.movable) {
      out.splice(Math.min(index, out.length), 0, entry);
      return;
    }
    const before = list.items[index - 1];
    const at = before ? out.findIndex((e) => e.id === before.id) : -1;
    out.splice(at + 1, 0, entry);
  });
  return out;
}

export interface SiteLayoutRow {
  page: string;
  sections: unknown;
  draft: unknown;
}

export function resolveSiteLayouts(
  rows: readonly SiteLayoutRow[],
  { draft = false }: { draft?: boolean } = {},
): SiteLayoutMap {
  const byKey = new Map(rows.map((row) => [row.page, row]));
  const out: Record<string, ResolvedLayoutEntry[]> = {};
  for (const list of SITE_LAYOUTS) {
    const row = byKey.get(list.key);
    const stored =
      (draft ? parseStoredLayout(row?.draft) : null) ??
      parseStoredLayout(row?.sections);
    out[list.key] = resolveLayout(list.key, stored);
  }
  return out as SiteLayoutMap;
}

/** Ids shown, in order. */
export function visibleIds(entries: readonly ResolvedLayoutEntry[]): string[] {
  return entries.filter((e) => !e.hidden).map((e) => e.id);
}

/** True when two orders are the same (used to store nothing for "as coded"). */
export function isDefaultLayout(
  key: string,
  entries: readonly ResolvedLayoutEntry[],
): boolean {
  const def = resolveLayout(key, null);
  return (
    def.length === entries.length &&
    def.every(
      (e, i) => e.id === entries[i]?.id && e.hidden === entries[i]?.hidden,
    )
  );
}
