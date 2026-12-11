import { prisma, type PhotoFocus } from "@onwei/database";
import { writeAuditLog } from "../admin/auditLog";
import type { AuditActor } from "../admin/types";

/**
 * Every storefront photo staff can replace from admin (Website content >
 * Site photos, owner 2026-12-10). The original file stays in the code as the
 * fallback, so a spot with nothing uploaded (or a removed upload) still
 * shows a photo. Hand-drawn artwork (arrows, underlines, stamps, highlights,
 * the footer and waitlist card art) is not here on purpose: it is placed to
 * fit words in the Figma layout.
 */
export interface SitePhotoSlot {
  key: string;
  /** Admin tab. */
  page:
    | "Homepage"
    | "Shop all"
    | "Our story"
    | "Contact"
    | "Insiders"
    | "Pre-orders";
  label: string;
  /** Where it shows, in plain words. */
  where: string;
  /** Best shape and size, for the person uploading. */
  size: string;
  defaultSrc: string;
  defaultAlt: string;
  defaultFocus: PhotoFocus;
  /** Shows a separate phone photo field (layouts that crop differently). */
  hasMobile: boolean;
}

export const SITE_PHOTO_SLOTS = [
  {
    key: "home.hero.pickleball",
    page: "Homepage",
    label: "Pickleball banner",
    where: "Top of the homepage, the pickleball banner",
    size: "Tall on phones, wide on computers. At least 1600 × 1400.",
    defaultSrc: "/images/hero/pickleball-paddle-court.jpg",
    defaultAlt: "An Onwei paddle and two balls on a pickleball court",
    defaultFocus: "CENTER",
    hasMobile: true,
  },
  {
    key: "home.hero.pilates",
    page: "Homepage",
    label: "Pilates banner",
    where: "Top of the homepage, the pilates banner",
    size: "Tall on phones, wide on computers. At least 1600 × 1400.",
    defaultSrc: "/images/hero/pilates-mat-hold.jpg",
    defaultAlt: "Someone carrying a rolled Onwei mat",
    defaultFocus: "CENTER",
    hasMobile: true,
  },
  {
    key: "home.about",
    page: "Homepage",
    label: "About Onwei photo",
    where: "Homepage, beside the About Onwei text",
    size: "Portrait, 4:5. At least 1200 × 1500.",
    defaultSrc: "/images/about/photo.png",
    defaultAlt: "Blurred motion shot of an athlete moving on court",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
  {
    key: "home.tile.pickleball",
    page: "Homepage",
    label: "Pickleball shop tile",
    where:
      "Homepage shop row, Pickleball tab, before the products (computers only). The words sit at the top.",
    size: "Tall, 3:4. At least 1200 × 1600.",
    defaultSrc: "/images/product-grid/tile-pickleball.jpg",
    defaultAlt: "",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
  {
    key: "home.tile.pilates",
    page: "Homepage",
    label: "Pilates shop tile",
    where:
      "Homepage shop row, Pilates tab, before the products (computers only). The words sit in the middle.",
    size: "Tall, 3:4. At least 1200 × 1600.",
    defaultSrc: "/images/product-grid/tile-pilates.jpg",
    defaultAlt: "",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
  {
    key: "home.video",
    page: "Homepage",
    label: "Video cover",
    where: "Homepage “Designed to Move and Play” video, shown before it plays",
    size: "Wide 16:9 for computers (at least 1920 × 1080), tall 9:16 for phones.",
    defaultSrc: "/images/showcase/video-poster.png",
    defaultAlt: "Rolled yoga mat, video preview",
    defaultFocus: "CENTER",
    hasMobile: true,
  },
  {
    key: "reviews.photo1",
    page: "Homepage",
    label: "Review wall photo 1",
    where:
      "Between the review cards on the homepage and Shop all (shows twice in the row)",
    size: "Landscape, about 7:6. At least 1000 × 860.",
    defaultSrc: "/images/reviews/photo-1.png",
    defaultAlt: "Hands smoothing out a rolled yoga mat",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
  {
    key: "reviews.photo2",
    page: "Homepage",
    label: "Review wall photo 2",
    where: "Between the review cards on the homepage and Shop all",
    size: "Landscape, about 7:6. At least 1000 × 860.",
    defaultSrc: "/images/reviews/photo-2.png",
    defaultAlt: "Blurred motion shot of an athlete on court",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
  {
    key: "shop.promo.pickleball",
    page: "Shop all",
    label: "Pickleball promo photo",
    where: "Shop all and Pickleball pages, after the paddles",
    size: "Portrait, 375:454. At least 750 × 908.",
    defaultSrc: "/images/collection/promo-pickleball.png",
    defaultAlt: "Athlete mid-swing with a pickleball paddle",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
  {
    key: "shop.promo.pilates",
    page: "Shop all",
    label: "Pilates promo photo",
    where: "Shop all and Pilates pages, beside the mats",
    size: "Portrait, 375:454. At least 750 × 908.",
    defaultSrc: "/images/collection/promo-pilates.png",
    defaultAlt: "Athlete in a Pilates pose",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
  {
    key: "shop.video",
    page: "Shop all",
    label: "Video cover",
    where: "Shop all video, shown before it plays",
    size: "Wide 16:9 for computers (at least 1920 × 1080), tall 9:16 for phones.",
    defaultSrc: "/images/collection/video-poster.png",
    defaultAlt: "Athlete in motion on court, video preview",
    defaultFocus: "CENTER",
    hasMobile: true,
  },
  {
    key: "story.sabhya",
    page: "Our story",
    label: "Sabhya",
    where: "Our story, Sabhya's card",
    size: "Portrait or square. At least 1200 × 1500.",
    defaultSrc: "/images/about-us/sabhya.png",
    defaultAlt:
      "Sabhya, Onwei co-founder, playing table tennis in a tournament",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
  {
    key: "story.sakshi",
    page: "Our story",
    label: "Sakshi",
    where: "Our story, Sakshi's card",
    size: "Portrait or square. At least 1200 × 1500.",
    defaultSrc: "/images/about-us/sakshi.jpg",
    defaultAlt: "Sakshi, Onwei co-founder, holding an Onwei yoga mat",
    defaultFocus: "TOP",
    hasMobile: false,
  },
  {
    key: "story.couple",
    page: "Our story",
    label: "Sabhya and Sakshi",
    where: "Our story, the big photo of the two founders",
    size: "Wide 16:9 on computers, 4:5 on phones. At least 2000 × 1500.",
    defaultSrc: "/images/about-us/married.jpg",
    defaultAlt: "Sabhya and Sakshi at a theatre together",
    defaultFocus: "TOP",
    hasMobile: false,
  },
  {
    key: "shared.plank",
    page: "Insiders",
    label: "Plank photo",
    where:
      "Insiders and waitlist pages beside the signup form, and Our story on phones",
    size: "Portrait or square. At least 1400 × 1400.",
    defaultSrc: "/images/waitlist/photo/photo.jpg",
    defaultAlt: "Two people holding a plank on Onwei yoga mats",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
  {
    key: "contact.photo",
    page: "Contact",
    label: "Contact photo",
    where: "Contact page, beside the contact details",
    size: "Portrait or square. At least 1400 × 1400.",
    defaultSrc: "/images/hero/pilates-bg.png",
    defaultAlt: "A rolled-up Onwei mat",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
  {
    key: "preorder.popup",
    page: "Pre-orders",
    label: "Pre-order pop-up photo",
    where: "The launch pop-up that opens while pre-orders are live",
    size: "Wide, about 16:9. At least 1600 × 900.",
    defaultSrc: "/images/hero/pickleball-paddle-court.jpg",
    defaultAlt: "An Onwei paddle on a pickleball court",
    defaultFocus: "CENTER",
    hasMobile: false,
  },
] as const satisfies readonly SitePhotoSlot[];

export type SitePhotoKey = (typeof SITE_PHOTO_SLOTS)[number]["key"];

export const SITE_PHOTO_PAGES = [
  "Homepage",
  "Shop all",
  "Our story",
  "Contact",
  "Insiders",
  "Pre-orders",
] as const;

export const PHOTO_FOCUS_VALUES = [
  "CENTER",
  "TOP",
  "BOTTOM",
  "LEFT",
  "RIGHT",
] as const satisfies readonly PhotoFocus[];

export function findSitePhotoSlot(key: string): SitePhotoSlot | undefined {
  return SITE_PHOTO_SLOTS.find((slot) => slot.key === key);
}

/** What a page draws for one spot: the upload if there is one, else the original. */
export interface ResolvedSitePhoto {
  src: string;
  /** Phone version; the main photo when none was uploaded. */
  mobileSrc: string;
  alt: string;
  focus: PhotoFocus;
  /** True when staff replaced the original. */
  replaced: boolean;
}

export type SitePhotoMap = Record<SitePhotoKey, ResolvedSitePhoto>;

type StoredRow = {
  slot: string;
  imageUrl: string;
  mobileImageUrl: string | null;
  altText: string | null;
  focus: PhotoFocus;
};

/** Pure: merges stored rows over the originals. Unknown slots are ignored. */
export function resolveSitePhotos(rows: readonly StoredRow[]): SitePhotoMap {
  const byKey = new Map(rows.map((row) => [row.slot, row]));
  const entries = SITE_PHOTO_SLOTS.map((slot): [string, ResolvedSitePhoto] => {
    const row = byKey.get(slot.key);
    if (!row || !row.imageUrl) {
      return [
        slot.key,
        {
          src: slot.defaultSrc,
          mobileSrc: slot.defaultSrc,
          alt: slot.defaultAlt,
          focus: slot.defaultFocus,
          replaced: false,
        },
      ];
    }
    return [
      slot.key,
      {
        src: row.imageUrl,
        mobileSrc: (slot.hasMobile ? row.mobileImageUrl : null) ?? row.imageUrl,
        alt: row.altText ?? slot.defaultAlt,
        focus: row.focus,
        replaced: true,
      },
    ];
  });
  return Object.fromEntries(entries) as SitePhotoMap;
}

/** Every spot, resolved. If the table can't be read, the originals show. */
export async function getSitePhotos(): Promise<SitePhotoMap> {
  try {
    const rows = await prisma.sitePhoto.findMany();
    return resolveSitePhotos(rows);
  } catch (error) {
    console.error("[site-photos] read failed, showing originals", error);
    return resolveSitePhotos([]);
  }
}

/** The stored rows, for the admin page. */
export async function listSitePhotoRows() {
  return prisma.sitePhoto.findMany();
}

export interface SaveSitePhotoInput {
  /** New main photo; omitted keeps the current one. */
  imageUrl?: string;
  /** New phone photo; null removes it (the main photo is used). */
  mobileImageUrl?: string | null;
  altText?: string | null;
  focus?: PhotoFocus;
}

export type SaveSitePhotoResult = { ok: true } | { ok: false; error: string };

/**
 * Saves a spot. The first save needs a main photo; later saves can change
 * only the description, focus or phone photo.
 */
export async function saveSitePhoto(
  key: string,
  input: SaveSitePhotoInput,
  actor: AuditActor,
): Promise<SaveSitePhotoResult> {
  const slot = findSitePhotoSlot(key);
  if (!slot) return { ok: false, error: "That photo spot doesn't exist." };
  if (input.mobileImageUrl && !slot.hasMobile) {
    return { ok: false, error: "This spot has no separate phone photo." };
  }
  const before = await prisma.sitePhoto.findUnique({ where: { slot: key } });
  if (!before && !input.imageUrl) {
    return { ok: false, error: "Upload a photo first." };
  }
  const altText =
    input.altText === undefined
      ? undefined
      : input.altText?.trim().slice(0, 200) || null;
  // Create and update are separate: the first save must carry a photo.
  const after = before
    ? await prisma.sitePhoto.update({
        where: { slot: key },
        data: {
          ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
          ...(input.mobileImageUrl !== undefined
            ? { mobileImageUrl: input.mobileImageUrl }
            : {}),
          ...(altText !== undefined ? { altText } : {}),
          ...(input.focus ? { focus: input.focus } : {}),
          updatedByStaffId: actor.staffUserId,
        },
      })
    : await prisma.sitePhoto.create({
        data: {
          slot: key,
          imageUrl: input.imageUrl!,
          mobileImageUrl: input.mobileImageUrl ?? null,
          altText: altText ?? null,
          focus: input.focus ?? slot.defaultFocus,
          updatedByStaffId: actor.staffUserId,
        },
      });
  await writeAuditLog({
    staffUserId: actor.staffUserId,
    action: "sitePhoto.save",
    entityType: "SitePhoto",
    entityId: key,
    beforeState: before ?? undefined,
    afterState: after,
  });
  return { ok: true };
}

/** Back to the original file from the code. */
export async function resetSitePhoto(
  key: string,
  actor: AuditActor,
): Promise<SaveSitePhotoResult> {
  if (!findSitePhotoSlot(key)) {
    return { ok: false, error: "That photo spot doesn't exist." };
  }
  const before = await prisma.sitePhoto.findUnique({ where: { slot: key } });
  if (!before) return { ok: true };
  await prisma.sitePhoto.delete({ where: { slot: key } });
  await writeAuditLog({
    staffUserId: actor.staffUserId,
    action: "sitePhoto.reset",
    entityType: "SitePhoto",
    entityId: key,
    beforeState: before,
  });
  return { ok: true };
}
