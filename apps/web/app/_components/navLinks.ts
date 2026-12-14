// One nav for every page, desktop and mobile (owner, 2026-11-24): the
// Homepage links (Figma 758:2246) everywhere. "find your wei" is off the nav
// for now (client feedback 2026-11-16), "insiders" stays as a plain link.
// Names, order and hidden links come from admin (Site text > Header and
// menus); where each link goes is fixed in core's SITE_LAYOUTS.
import {
  SITE_LAYOUTS,
  visibleIds,
  type SiteContent,
  type SiteTextKey,
} from "@onwei/core";

export interface NavLink {
  label: string;
  href: string;
}

const NAV_TEXT: Record<string, SiteTextKey> = {
  shopAll: "nav.shopAll",
  pickleball: "nav.pickleball",
  pilates: "nav.pilates",
  ourStory: "nav.ourStory",
  insiders: "nav.insiders",
};

const NAV_HREF = new Map<string, string | undefined>(
  SITE_LAYOUTS.find((list) => list.key === "nav")!.items.map((item) => [
    item.id,
    item.href,
  ]),
);

/** The menu links, named and ordered as set in admin. */
export function navLinks({ text, layouts }: SiteContent): NavLink[] {
  return visibleIds(layouts.nav).flatMap((id) => {
    const href = NAV_HREF.get(id);
    const key = NAV_TEXT[id];
    return href && key ? [{ label: text[key], href }] : [];
  });
}
