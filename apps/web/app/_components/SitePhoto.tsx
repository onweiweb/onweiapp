import Image from "@/_components/ScaledImage";
import type { ResolvedSitePhoto } from "@onwei/core";

// A storefront photo staff can replace in admin (Site photos). Fills its
// box (object-cover) with the chosen focus. When the spot has a separate
// phone photo, phones get that one and computers the main one.
const FOCUS = {
  CENTER: "object-center",
  TOP: "object-top",
  BOTTOM: "object-bottom",
  LEFT: "object-left",
  RIGHT: "object-right",
} as const;

export function focusClass(photo: ResolvedSitePhoto): string {
  return FOCUS[photo.focus];
}

export function SitePhoto({
  photo,
  sizes,
  className = "",
  alt,
  priority,
  loading,
}: {
  photo: ResolvedSitePhoto;
  sizes: string;
  /** Extra classes on the image (rounding, layering). */
  className?: string;
  /** Overrides the description, e.g. "" for a decorative photo. */
  alt?: string;
  priority?: boolean;
  loading?: "eager" | "lazy";
}) {
  const text = alt ?? photo.alt;
  const cls = `object-cover ${FOCUS[photo.focus]} ${className}`;
  if (photo.mobileSrc === photo.src) {
    return (
      <Image
        fill
        sizes={sizes}
        priority={priority}
        loading={loading}
        alt={text}
        src={photo.src}
        className={cls}
      />
    );
  }
  return (
    <>
      <Image
        fill
        sizes={sizes}
        priority={priority}
        loading={loading}
        alt={text}
        src={photo.mobileSrc}
        className={`${cls} desk:hidden`}
      />
      <Image
        fill
        sizes={sizes}
        priority={priority}
        loading={loading}
        alt={text}
        src={photo.src}
        className={`${cls} max-desk:hidden`}
      />
    </>
  );
}
