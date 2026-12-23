/**
 * Every storefront line staff can reword from admin (Website content > Site
 * text). Same idea as Site photos: the words below are today's copy and stay
 * the fallback, the SiteText table only holds changes. A spot with nothing
 * saved shows exactly what is written here.
 *
 * Pure module (no database), safe to import from browser code.
 *
 * Adding a spot: add it here with the page's current words as `default`
 * (verbatim), then read `text["your.key"]` where the words used to be.
 * Line breaks in a value are "\n"; render them with `textLines()` (web).
 */

export type SiteTextPage =
  "Header and menus" | "Footer" | "Homepage" | "Search and SEO";

export interface SiteTextSlot {
  key: string;
  /** Admin tab. */
  page: SiteTextPage;
  /** Group heading inside the tab. */
  section: string;
  /** Field label, in plain words. */
  label: string;
  /** Where it shows, or anything the editor should know. */
  help?: string;
  default: string;
  maxLength: number;
  /** Allows line breaks (Enter) in the box. */
  multiline?: boolean;
  /** Blanks the line must keep, for example "{amount}". */
  tokens?: readonly string[];
  /**
   * Shown in admin but not editable, with this reason. Used where hand-drawn
   * art is placed on exact words.
   */
  locked?: string;
}

const ART_NEAR =
  "Hand-drawn art sits next to this line. Keep it about the same length, and check it in Preview on a phone and a computer.";

export const SITE_TEXT_SLOTS = [
  // Header and menus
  {
    key: "header.strip.freeOver",
    page: "Header and menus",
    section: "Top strip",
    label: "Free shipping line (with a minimum)",
    help: "Shows when free shipping starts at an order amount. {amount} becomes that amount, for example ₹1,999.",
    default: "Free shipping on orders over {amount}",
    maxLength: 60,
    tokens: ["{amount}"],
  },
  {
    key: "header.strip.freeAll",
    page: "Header and menus",
    section: "Top strip",
    label: "Free shipping line (no minimum)",
    help: "Shows when every order ships free.",
    default: "Free shipping on every order",
    maxLength: 60,
  },
  {
    key: "header.strip.tagline",
    page: "Header and menus",
    section: "Top strip",
    label: "Tagline beside it",
    help: "Computers only.",
    default: "/on-way/ When you stop waiting to feel ready and just show up",
    maxLength: 80,
  },
  {
    key: "nav.shopAll",
    page: "Header and menus",
    section: "Main menu link names",
    label: "Shop all link",
    default: "Shop All",
    maxLength: 20,
  },
  {
    key: "nav.pickleball",
    page: "Header and menus",
    section: "Main menu link names",
    label: "Pickleball link",
    default: "Pickleball",
    maxLength: 20,
  },
  {
    key: "nav.pilates",
    page: "Header and menus",
    section: "Main menu link names",
    label: "Pilates link",
    default: "Pilates",
    maxLength: 20,
  },
  {
    key: "nav.ourStory",
    page: "Header and menus",
    section: "Main menu link names",
    label: "Our story link",
    default: "our story",
    maxLength: 20,
  },
  {
    key: "nav.insiders",
    page: "Header and menus",
    section: "Main menu link names",
    label: "Insiders link",
    default: "insiders",
    maxLength: 20,
  },
  {
    key: "mobileMenu.search",
    page: "Header and menus",
    section: "Phone menu buttons",
    label: "Search button",
    default: "Search",
    maxLength: 12,
  },
  {
    key: "mobileMenu.account",
    page: "Header and menus",
    section: "Phone menu buttons",
    label: "Account button",
    default: "Account",
    maxLength: 12,
  },
  {
    key: "mobileMenu.contact",
    page: "Header and menus",
    section: "Phone menu buttons",
    label: "Contact button",
    default: "Contact",
    maxLength: 12,
  },

  // Footer
  {
    key: "footer.newsletter.title",
    page: "Footer",
    section: "Newsletter",
    label: "Heading",
    help: "On phones everywhere, and on computers on every page except the homepage. Press Enter for the line break.",
    default: "Stay in\nthe loop",
    maxLength: 30,
    multiline: true,
  },
  {
    key: "footer.newsletter.titleHome",
    page: "Footer",
    section: "Newsletter",
    label: "Heading on the homepage (computers)",
    default: "Move with\nOnwei",
    maxLength: 30,
    multiline: true,
  },
  {
    key: "footer.newsletter.body1",
    page: "Footer",
    section: "Newsletter",
    label: "Text, first line",
    help: "The three lines run together on computers and sit on their own lines on phones.",
    default: "New releases, movement stories,",
    maxLength: 50,
  },
  {
    key: "footer.newsletter.body2",
    page: "Footer",
    section: "Newsletter",
    label: "Text, second line",
    default: "and what's moving at Onwei -",
    maxLength: 50,
  },
  {
    key: "footer.newsletter.body3",
    page: "Footer",
    section: "Newsletter",
    label: "Text, third line",
    default: "no unnecessary pings!",
    maxLength: 50,
  },
  {
    key: "footer.col.shop",
    page: "Footer",
    section: "Link column headings",
    label: "Shop column",
    default: "Shop",
    maxLength: 16,
  },
  {
    key: "footer.col.about",
    page: "Footer",
    section: "Link column headings",
    label: "About column",
    default: "About",
    maxLength: 16,
  },
  {
    key: "footer.col.policies",
    page: "Footer",
    section: "Link column headings",
    label: "Policies column",
    default: "Policies",
    maxLength: 16,
  },
  {
    key: "footer.col.connect",
    page: "Footer",
    section: "Link column headings",
    label: "Social links column",
    default: "Connect",
    maxLength: 16,
  },
  {
    key: "footer.link.pickleball",
    page: "Footer",
    section: "Footer link names",
    label: "Pickleball",
    default: "Pickleball",
    maxLength: 24,
  },
  {
    key: "footer.link.pilates",
    page: "Footer",
    section: "Footer link names",
    label: "Pilates",
    default: "Pilates",
    maxLength: 24,
  },
  {
    key: "footer.link.bestsellers",
    page: "Footer",
    section: "Footer link names",
    label: "Shop all (Bestsellers)",
    default: "Bestsellers",
    maxLength: 24,
  },
  {
    key: "footer.link.findYourWei",
    page: "Footer",
    section: "Footer link names",
    label: "Insiders page (Find your wei)",
    help: "Computers only.",
    default: "Find Your Wei",
    maxLength: 24,
  },
  {
    key: "footer.link.ourStory",
    page: "Footer",
    section: "Footer link names",
    label: "Our story",
    default: "Our Story",
    maxLength: 24,
  },
  {
    key: "footer.link.blogs",
    page: "Footer",
    section: "Footer link names",
    label: "Blogs",
    default: "Blogs",
    maxLength: 24,
  },
  {
    key: "footer.link.faqs",
    page: "Footer",
    section: "Footer link names",
    label: "FAQs",
    default: "FAQs",
    maxLength: 24,
  },
  {
    key: "footer.link.contact",
    page: "Footer",
    section: "Footer link names",
    label: "Contact",
    default: "Contact Us",
    maxLength: 24,
  },
  {
    key: "footer.link.returns",
    page: "Footer",
    section: "Footer link names",
    label: "Returns page (computers)",
    default: "Return Policy",
    maxLength: 24,
  },
  {
    key: "footer.link.returnsPhone",
    page: "Footer",
    section: "Footer link names",
    label: "Returns page (phones)",
    help: "Phones have a narrow column. Press Enter to choose where it breaks.",
    default: "Shipping & Returns",
    maxLength: 24,
    multiline: true,
  },
  {
    key: "footer.link.privacy",
    page: "Footer",
    section: "Footer link names",
    label: "Privacy policy",
    default: "Privacy Policy",
    maxLength: 24,
  },
  {
    key: "footer.link.terms",
    page: "Footer",
    section: "Footer link names",
    label: "Terms (computers)",
    default: "Terms & Conditions",
    maxLength: 24,
  },
  {
    key: "footer.link.termsPhone",
    page: "Footer",
    section: "Footer link names",
    label: "Terms (phones)",
    help: "Press Enter to choose where it breaks.",
    default: "Terms\n& Conditions",
    maxLength: 24,
    multiline: true,
  },
  {
    key: "footer.link.warranty",
    page: "Footer",
    section: "Footer link names",
    label: "Warranty",
    default: "Warranty",
    maxLength: 24,
  },
  {
    key: "footer.brand.word",
    page: "Footer",
    section: "Brand meaning (computers)",
    label: "Word",
    default: "on·wei",
    maxLength: 12,
  },
  {
    key: "footer.brand.say",
    page: "Footer",
    section: "Brand meaning (computers)",
    label: "How to say it",
    default: "\\ on-way \\",
    maxLength: 20,
  },
  {
    key: "footer.brand.rhyme",
    page: "Footer",
    section: "Brand meaning (computers)",
    label: "Line on the green marker",
    locked:
      "This line sits on a hand-drawn green marker cut to its length. Ask your designer to change it.",
    default: 'rhymes with "on the way." because you already are.',
    maxLength: 60,
  },
  {
    key: "footer.brand.noun",
    page: "Footer",
    section: "Brand meaning (computers)",
    label: "Dictionary heading",
    default: "ONWEI (n.)",
    maxLength: 20,
  },
  {
    key: "footer.brand.meaning1",
    page: "Footer",
    section: "Brand meaning (computers)",
    label: "Meaning 1",
    default:
      "The weight of your own effort. The only thing that's always yours.",
    maxLength: 160,
  },
  {
    key: "footer.brand.meaning2",
    page: "Footer",
    section: "Brand meaning (computers)",
    label: "Meaning 2",
    default:
      "From On - present, engaged, showing up - and Wei (为) - intentional action. Not hustle. Not noise. Just the choice to participate.",
    maxLength: 220,
  },
  {
    key: "footer.brand.meaning3",
    page: "Footer",
    section: "Brand meaning (computers)",
    label: "Meaning 3 (bold)",
    default:
      "The feeling when you stop waiting to feel ready and just show up.\nBecause progress belongs to those who - Show up. Stay on.",
    maxLength: 220,
    multiline: true,
  },
  {
    key: "footer.copyright",
    page: "Footer",
    section: "Bottom strip",
    label: "Copyright line",
    default: "©2026 ONWEI",
    maxLength: 40,
  },

  // Homepage
  {
    key: "home.hero.pickleball.title1",
    page: "Homepage",
    section: "Pickleball banner",
    label: "Headline, first part",
    help: "On phones the two parts sit on their own lines.",
    default: "Made for",
    maxLength: 24,
  },
  {
    key: "home.hero.pickleball.title2",
    page: "Homepage",
    section: "Pickleball banner",
    label: "Headline, second part",
    default: "everyday play",
    maxLength: 24,
  },
  {
    key: "home.hero.pickleball.button",
    page: "Homepage",
    section: "Pickleball banner",
    label: "Button",
    default: "shop pickleball",
    maxLength: 24,
  },
  {
    key: "home.hero.pickleball.note",
    page: "Homepage",
    section: "Pickleball banner",
    label: "Handwritten note",
    help: ART_NEAR,
    default: "Serve. Rally. Repeat.",
    maxLength: 24,
  },
  {
    key: "home.hero.pilates.title1",
    page: "Homepage",
    section: "Pilates banner",
    label: "Headline, line 1",
    default: "Movement,",
    maxLength: 16,
  },
  {
    key: "home.hero.pilates.title2",
    page: "Homepage",
    section: "Pilates banner",
    label: "Headline, line 2",
    help: "On phones lines 2 and 3 sit on their own lines; on computers they share one.",
    default: "your",
    maxLength: 16,
  },
  {
    key: "home.hero.pilates.title3",
    page: "Homepage",
    section: "Pilates banner",
    label: "Headline, line 3",
    help: ART_NEAR,
    default: "own way",
    maxLength: 16,
  },
  {
    key: "home.hero.pilates.button",
    page: "Homepage",
    section: "Pilates banner",
    label: "Button",
    default: "shop pilates",
    maxLength: 24,
  },
  {
    key: "home.hero.pilates.note1",
    page: "Homepage",
    section: "Pilates banner",
    label: "Handwritten note, first part",
    help: ART_NEAR,
    default: "Not perfect,",
    maxLength: 18,
  },
  {
    key: "home.hero.pilates.note2",
    page: "Homepage",
    section: "Pilates banner",
    label: "Handwritten note, second part",
    default: "just consistent",
    maxLength: 18,
  },
  {
    key: "home.about.headline",
    page: "Homepage",
    section: "About Onwei",
    label: "Headline",
    locked:
      "Hand-drawn circles and underlines are placed on the words move, intent and athlete. Ask your designer to change this headline.",
    default: "Built to move,\nBuilt with intent,\nBuilt by an athlete.",
    maxLength: 80,
    multiline: true,
  },
  {
    key: "home.about.bodyPhone",
    page: "Homepage",
    section: "About Onwei",
    label: "Text on phones",
    default:
      "Onwei is for people who don't live in one lane - people constantly in motion between work, wellness, play, and everything else.",
    maxLength: 220,
    multiline: true,
  },
  {
    key: "home.about.body",
    page: "Homepage",
    section: "About Onwei",
    label: "Text on computers",
    help: "Leave an empty line between paragraphs.",
    default:
      "Serious doesn't just mean intense. It means you show up, three times a week, every week, whether or not anyone's watching.\n\nBecause underneath it all, its about joy. The kind that comes from moving.\n\nOnwei is for people who don't live in one lane, people constantly in motion between work, wellness, play, and everything else.\n\nWe didn't build this in a boardroom. We built it the way we live, on courts, on mats, showing up for ourselves first.",
    maxLength: 700,
    multiline: true,
  },
  {
    key: "home.about.buttonPhone",
    page: "Homepage",
    section: "About Onwei",
    label: "Button on phones",
    default: "meet the founders",
    maxLength: 24,
  },
  {
    key: "home.about.button",
    page: "Homepage",
    section: "About Onwei",
    label: "Button on computers",
    default: "our story",
    maxLength: 24,
  },
  {
    key: "home.shop.kicker",
    page: "Homepage",
    section: "Shop row",
    label: "Small line above the heading",
    default: "Shop our gear",
    maxLength: 40,
  },
  {
    key: "home.shop.title1",
    page: "Homepage",
    section: "Shop row",
    label: "Heading, first part",
    help: "On computers the second part starts a new line.",
    default: "Seriously fun fitness gear",
    maxLength: 40,
  },
  {
    key: "home.shop.title2",
    page: "Homepage",
    section: "Shop row",
    label: "Heading, second part",
    default: "for everyday movers.",
    maxLength: 40,
  },
  {
    key: "home.shop.tabPickleball",
    page: "Homepage",
    section: "Shop row",
    label: "Pickleball tab (computers)",
    default: "pickle ball",
    maxLength: 14,
  },
  {
    key: "home.shop.tabPickleballPhone",
    page: "Homepage",
    section: "Shop row",
    label: "Pickleball tab (phones)",
    default: "pickleball",
    maxLength: 14,
  },
  {
    key: "home.shop.tabPilates",
    page: "Homepage",
    section: "Shop row",
    label: "Pilates tab",
    default: "pilates",
    maxLength: 14,
  },
  {
    key: "home.shop.tilePickleball",
    page: "Homepage",
    section: "Shop row",
    label: "Pickleball photo tile line",
    help: "Computers only. Shows when no review is picked for the homepage.",
    default: "Made for everyday play",
    maxLength: 40,
  },
  {
    key: "home.shop.tilePickleballButton",
    page: "Homepage",
    section: "Shop row",
    label: "Pickleball photo tile button",
    default: "Shop pickleball",
    maxLength: 24,
  },
  {
    key: "home.shop.tilePilates",
    page: "Homepage",
    section: "Shop row",
    label: "Pilates photo tile line",
    help: "Computers only. Shows when no review is picked for the homepage.",
    default: "Movement, your own way",
    maxLength: 40,
  },
  {
    key: "home.shop.tilePilatesButton",
    page: "Homepage",
    section: "Shop row",
    label: "Pilates photo tile button",
    default: "Shop pilates",
    maxLength: 24,
  },
  {
    key: "home.reviews.title1",
    page: "Homepage",
    section: "Reviews",
    label: "Heading, before the number",
    help: "The movers number (set under Homepage sections) goes between the two parts.",
    default: "Chosen by",
    maxLength: 24,
  },
  {
    key: "home.reviews.title2",
    page: "Homepage",
    section: "Reviews",
    label: "Heading, after the number",
    help: ART_NEAR,
    default: "everyday movers",
    maxLength: 24,
  },
  {
    key: "home.video.title",
    page: "Homepage",
    section: "Video",
    label: "Heading",
    default: "Designed to Move and Play.",
    maxLength: 40,
  },
  {
    key: "home.video.note",
    page: "Homepage",
    section: "Video",
    label: "Handwritten note",
    default: "at your pace",
    maxLength: 20,
  },
  {
    key: "home.join.title",
    page: "Homepage",
    section: "Join the movement",
    label: "Heading",
    default: "Join the Movement",
    maxLength: 30,
  },
  {
    key: "home.join.body1",
    page: "Homepage",
    section: "Join the movement",
    label: "Text, first line",
    help: "On computers each part starts a new line. On phones the first two run together.",
    default: "Movement events, community sessions, early",
    maxLength: 60,
  },
  {
    key: "home.join.body2",
    page: "Homepage",
    section: "Join the movement",
    label: "Text, second line",
    default: "access, product testing, and exclusive rewards -",
    maxLength: 60,
  },
  {
    key: "home.join.body3",
    page: "Homepage",
    section: "Join the movement",
    label: "Text, third line",
    default: "and a say in what we build next!",
    maxLength: 60,
  },
  {
    key: "home.join.button",
    page: "Homepage",
    section: "Join the movement",
    label: "Button on computers",
    default: "Find Your Wei",
    maxLength: 24,
  },
  {
    key: "home.join.buttonPhone",
    page: "Homepage",
    section: "Join the movement",
    label: "Button on phones",
    default: "Move With Onwei",
    maxLength: 24,
  },
  {
    key: "home.journal.title",
    page: "Homepage",
    section: "Blog posts",
    label: "Heading",
    locked:
      'A hand-drawn underline is placed under the word "playbook". Ask your designer to change this heading.',
    default: "from the\nplaybook",
    maxLength: 30,
    multiline: true,
  },
  {
    key: "home.journal.button",
    page: "Homepage",
    section: "Blog posts",
    label: "Button on computers",
    default: "explore blogs",
    maxLength: 24,
  },
  {
    key: "home.journal.buttonPhone",
    page: "Homepage",
    section: "Blog posts",
    label: "Button on phones",
    default: "view all blogs",
    maxLength: 24,
  },
  {
    key: "home.journal.readMore",
    page: "Homepage",
    section: "Blog posts",
    label: "Link under each post",
    default: "Read More",
    maxLength: 20,
  },
  {
    key: "instagram.note",
    page: "Homepage",
    section: "Instagram",
    label: "Handwritten note",
    help: "Shows on every page with the Instagram row. " + ART_NEAR,
    default: "follow us on instagram",
    maxLength: 26,
  },
  {
    key: "home.instagram.handle",
    page: "Homepage",
    section: "Instagram",
    label: "Heading on computers",
    default: "@OnweiMoves",
    maxLength: 20,
  },
  {
    key: "home.instagram.handlePhone",
    page: "Homepage",
    section: "Instagram",
    label: "Heading on phones",
    default: "@onwei",
    maxLength: 20,
  },

  // Search and SEO
  {
    key: "seo.home.title",
    page: "Search and SEO",
    section: "Homepage",
    label: "Page title (browser tab and Google)",
    default: "Home",
    maxLength: 60,
  },
  {
    key: "seo.home.description",
    page: "Search and SEO",
    section: "Homepage",
    label: "Description for Google",
    default: "Sports and Fitness accessories for everyday movers, from Onwei.",
    maxLength: 160,
  },
] as const satisfies readonly SiteTextSlot[];

export type SiteTextKey = (typeof SITE_TEXT_SLOTS)[number]["key"];
export type SiteTextMap = Record<SiteTextKey, string>;

export const SITE_TEXT_PAGES: readonly SiteTextPage[] = [
  "Header and menus",
  "Footer",
  "Homepage",
  "Search and SEO",
];

const SLOT_BY_KEY = new Map<string, SiteTextSlot>(
  SITE_TEXT_SLOTS.map((slot) => [slot.key, slot]),
);

export function findSiteTextSlot(key: string): SiteTextSlot | undefined {
  return SLOT_BY_KEY.get(key);
}

export interface SiteTextRow {
  key: string;
  value: string | null;
  draft: string | null;
}

/**
 * Every spot's words. `draft: true` (preview) shows unpublished changes.
 * Locked spots and rows for spots that no longer exist are ignored.
 */
export function resolveSiteText(
  rows: readonly SiteTextRow[],
  { draft = false }: { draft?: boolean } = {},
): SiteTextMap {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const out: Record<string, string> = {};
  for (const slot of SITE_TEXT_SLOTS as readonly SiteTextSlot[]) {
    const row = byKey.get(slot.key);
    const chosen =
      slot.locked || !row ? null : ((draft ? row.draft : null) ?? row.value);
    out[slot.key] = chosen ?? slot.default;
  }
  return out as SiteTextMap;
}

/** Fills blanks like {amount}. Unknown blanks are left as they are. */
export function fillSiteText(
  text: string,
  values: Record<string, string>,
): string {
  return text.replace(
    /\{(\w+)\}/g,
    (whole, name: string) => values[name] ?? whole,
  );
}

export type SiteTextCheck =
  { ok: true; value: string } | { ok: false; error: string };

/** Tidies and checks a value an editor typed, in plain words. */
export function checkSiteText(key: string, raw: string): SiteTextCheck {
  const slot = findSiteTextSlot(key);
  if (!slot) return { ok: false, error: "That text spot doesn't exist." };
  if (slot.locked) {
    return { ok: false, error: "This line can't be changed here." };
  }
  let value = raw.replace(/\r\n?/g, "\n");
  value = slot.multiline
    ? value
        .split("\n")
        .map((line) => line.trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : value.replace(/\s*\n\s*/g, " ").trim();
  value = value.replace(/[ \t]{2,}/g, " ");
  if (!value) return { ok: false, error: `"${slot.label}" can't be empty.` };
  if (value.length > slot.maxLength) {
    return {
      ok: false,
      error: `"${slot.label}" is too long: ${value.length} characters, the most that fits is ${slot.maxLength}.`,
    };
  }
  for (const token of slot.tokens ?? []) {
    if (!value.includes(token)) {
      return {
        ok: false,
        error: `"${slot.label}" must keep ${token}. It's filled in on the site.`,
      };
    }
  }
  return { ok: true, value };
}
