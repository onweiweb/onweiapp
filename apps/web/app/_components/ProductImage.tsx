"use client";

import { useState } from "react";
import type { ComponentProps } from "react";
import Image from "@/_components/ScaledImage";

export const NO_PHOTO_SRC = "/images/products/no-photo.svg";

// A product photo that falls back to the shared "photo coming soon" tile when
// there is no photo or it fails to load, so a missing image never shows as a
// blank box or a broken-image icon.
//
// A photo still loading when the page shows fades in once it arrives instead
// of popping in (owner, 2026-12-10). Set straight on the element (not a class)
// so the server's HTML never hides photos while scripts are still loading.
function fadeInWhenLoaded(img: HTMLImageElement | null) {
  if (!img || img.complete) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  img.style.opacity = "0";
  img.style.transition = "opacity 300ms ease-out";
  const show = () => {
    img.style.opacity = "";
  };
  img.addEventListener("load", show, { once: true });
  img.addEventListener("error", show, { once: true });
}

// Photos are drawn with multiply blending so a plain white background (most
// product shots) takes on the cream tile behind it (owner, 2026-12-10).
// Photos with a see-through background look the same either way.
export function ProductImage({
  src,
  alt,
  className,
  ...props
}: Omit<ComponentProps<typeof Image>, "src"> & {
  src: string | null | undefined;
}) {
  const [failed, setFailed] = useState(false);
  const url = !src || failed ? NO_PHOTO_SRC : src;
  return (
    <Image
      {...props}
      alt={alt}
      src={url}
      className={`mix-blend-multiply ${className ?? ""}`}
      unoptimized={url === NO_PHOTO_SRC ? true : props.unoptimized}
      onError={() => setFailed(true)}
      ref={fadeInWhenLoaded}
    />
  );
}
