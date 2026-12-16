"use client";

import { useEffect, useRef, useState } from "react";
import { ProductImage } from "@/_components/ProductImage";
import dynamic from "next/dynamic";
import { PickBadge } from "@/_components/PickBadge";
import type { ProductImageDTO } from "@onwei/core";
import { track } from "../../lib/analytics/track";

// The full-screen viewer (and its zoom library) loads only when a photo is
// opened, not with the page (2026-12-16: phones waited on it before taps worked).
const PhotoViewer = dynamic(
  () => import("@/_components/PhotoViewer").then((m) => m.PhotoViewer),
  { ssr: false },
);

// Figma (frame "PDP_draft 2", node 759:3026 "Img") only specs the static
// layout, 3 thumbnails + 1 large image, with no click/active state
// defined. Clicking a thumbnail swapping it into the main view is standard
// PDP gallery behavior, not literally shown in the file.
//
// Zoom (owner, 2026-12-10, no Figma frame, look approved in chat): on
// computers a click opens the photo full screen (the hover magnifier was
// dropped 2026-12-12, it jumped in as the mouse passed); on phones the photos
// swipe sideways with dots (phones had no thumbnails, so only the first
// photo was ever seen). A tap or click opens the full-screen PhotoViewer.
// Phones also get arrows on the photo and a row of photo previews (owner's references,
// 2026-12-12), and photo buttons never shrink when pressed (globals.css), which
// stopped swipes on Android.

export function ProductGallery({
  images,
  productName,
  productSlug,
  badge = null,
}: {
  images: ProductImageDTO[];
  productName: string;
  productSlug: string;
  /** The "Onwei loves" pill's words when this product is picked. */
  badge?: string | null;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [phoneIndex, setPhoneIndex] = useState(0);
  const phoneRow = useRef<HTMLDivElement>(null);
  const previewRow = useRef<HTMLDivElement>(null);

  // Keep the preview of the photo on show in view when there are many.
  useEffect(() => {
    const row = previewRow.current;
    const preview = row?.children[phoneIndex] as HTMLElement | undefined;
    if (!row || !preview) return;
    const left = preview.offsetLeft; // the row is `relative`, so this is within it
    if (
      left < row.scrollLeft ||
      left + preview.offsetWidth > row.scrollLeft + row.clientWidth
    ) {
      row.scrollTo({
        left: left - row.clientWidth / 2 + preview.offsetWidth / 2,
        behavior: "smooth",
      });
    }
  }, [phoneIndex]);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const selected = images[selectedIndex] ?? null;
  const photos = images.map((image) => ({
    url: image.url,
    alt: image.altText ?? productName,
  }));

  function openViewer(index: number) {
    if (images.length === 0) return;
    setViewerIndex(index);
    track("product_image_zoomed", {
      product_slug: productSlug,
      source: "gallery",
    });
  }

  /** Phones: slide the row to photo `index`. */
  function goTo(index: number) {
    const row = phoneRow.current;
    if (!row || images.length === 0) return;
    const next = Math.max(0, Math.min(images.length - 1, index));
    row.scrollTo({ left: next * row.clientWidth, behavior: "smooth" });
  }

  /** Computers: the previous or next photo. */
  function step(by: number) {
    setSelectedIndex((i) => Math.max(0, Math.min(images.length - 1, i + by)));
  }

  return (
    <div className="flex w-full gap-4 desk:sticky desk:top-28 desk:w-[53.375rem] desk:shrink-0 desk:self-start">
      {/* Computers: every photo as a small square preview (the one on show
          outlined), stacked from the top; scrolls when there are many. */}
      {images.length > 1 ? (
        <div className="no-scrollbar hidden max-h-[44.1875rem] w-[7rem] shrink-0 flex-col gap-3 overflow-y-auto p-0.5 desk:flex">
          {images.map((image, index) => (
            <button
              key={`${index}-${image.url}`}
              type="button"
              onClick={() => setSelectedIndex(index)}
              aria-label={`Show photo ${index + 1} of ${images.length}`}
              aria-current={index === selectedIndex ? "true" : undefined}
              className={`relative aspect-square w-full shrink-0 overflow-hidden rounded-[1rem] bg-[#f0e9da] transition-opacity ${index === selectedIndex ? "ring-2 ring-onwei-blue" : "opacity-60 hover:opacity-100"}`}
            >
              <ProductImage
                src={image.url}
                alt=""
                fill
                sizes="112px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}

      {/* Computers: the big photo. A click opens it full screen (no hover
          zoom, owner 2026-12-12); arrows and the arrow keys move between photos. */}
      <div
        className="relative hidden min-w-0 flex-1 desk:block"
        onKeyDown={(event) => {
          if (images.length < 2) return;
          if (event.key === "ArrowRight") step(1);
          if (event.key === "ArrowLeft") step(-1);
        }}
      >
        <button
          type="button"
          onClick={() => openViewer(selectedIndex)}
          disabled={images.length === 0}
          aria-label={`Zoom in on ${productName}`}
          className="relative block h-[44.1875rem] w-full cursor-zoom-in overflow-hidden rounded-[1.875rem] border border-onwei-blue bg-[#f0e9da] disabled:cursor-default"
        >
          <ProductImage
            src={selected?.url}
            alt={selected?.altText ?? productName}
            fill
            sizes="(min-width: 768px) 1600px, 100vw"
            className="object-contain p-4"
          />
          {images.length > 0 ? <ZoomBadge /> : null}
        </button>
        <PickBadge label={badge} />
        {images.length > 1 ? (
          <>
            <SlideArrow
              side="left"
              hidden={selectedIndex === 0}
              onClick={() => step(-1)}
            />
            <SlideArrow
              side="right"
              hidden={selectedIndex >= images.length - 1}
              onClick={() => step(1)}
            />
          </>
        ) : null}
      </div>

      {/* Phones: every photo, swiped sideways, dots underneath. */}
      <div className="flex w-full flex-col gap-3 desk:hidden">
        <div className="relative">
          <div
            ref={phoneRow}
            onScroll={(event) => {
              const el = event.currentTarget;
              if (el.clientWidth > 0) {
                setPhoneIndex(Math.round(el.scrollLeft / el.clientWidth));
              }
            }}
            className="no-scrollbar flex w-full snap-x snap-mandatory overflow-x-auto rounded-[1.875rem] border border-onwei-blue bg-[#f0e9da]"
          >
            {(images.length > 0 ? images : [null]).map((image, index) => (
              <button
                key={`${index}-${image?.url ?? "none"}`}
                type="button"
                onClick={() => openViewer(index)}
                disabled={!image}
                aria-label={
                  images.length > 1
                    ? `Zoom in on photo ${index + 1} of ${images.length}`
                    : `Zoom in on ${productName}`
                }
                className="relative aspect-square w-full shrink-0 snap-center"
              >
                <ProductImage
                  src={image?.url}
                  alt={image?.altText ?? productName}
                  fill
                  sizes="100vw"
                  // In a sideways row, so lazy loading would never fire. The
                  // first photo is the top of the page: it loads first.
                  loading="eager"
                  priority={index === 0}
                  className="object-contain p-6"
                />
                {image ? <ZoomBadge /> : null}
              </button>
            ))}
          </div>
          <PickBadge label={badge} />
          {images.length > 1 ? (
            <>
              <SlideArrow
                side="left"
                hidden={phoneIndex === 0}
                onClick={() => goTo(phoneIndex - 1)}
              />
              <SlideArrow
                side="right"
                hidden={phoneIndex >= images.length - 1}
                onClick={() => goTo(phoneIndex + 1)}
              />
            </>
          ) : null}
        </div>
        {images.length > 1 ? (
          // Every photo as a small preview under the big one (owner's
          // reference, 2026-12-12); the one on show is outlined.
          <div
            ref={previewRow}
            className="no-scrollbar relative flex gap-2 overflow-x-auto px-0.5 py-0.5"
          >
            {images.map((image, index) => (
              <button
                key={`${index}-${image.url}`}
                type="button"
                onClick={() => goTo(index)}
                aria-label={`Show photo ${index + 1} of ${images.length}`}
                aria-current={index === phoneIndex ? "true" : undefined}
                className={`relative size-16 shrink-0 overflow-hidden rounded-[0.75rem] bg-[#f0e9da] transition-opacity ${index === phoneIndex ? "ring-2 ring-onwei-blue" : "opacity-60"}`}
              >
                <ProductImage
                  src={image.url}
                  alt=""
                  fill
                  sizes="64px"
                  // In a sideways row, so lazy loading would never fire.
                  loading="eager"
                  className="object-cover"
                />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {viewerIndex !== null ? (
        <PhotoViewer
          photos={photos}
          startIndex={viewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      ) : null}
    </div>
  );
}

/** Phones: a round chevron on the photo's edge to slide to the next one. */
function SlideArrow({
  side,
  hidden,
  onClick,
}: {
  side: "left" | "right";
  hidden: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Previous photo" : "Next photo"}
      tabIndex={hidden ? -1 : undefined}
      aria-hidden={hidden || undefined}
      className={`absolute top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-onwei-beige/90 text-onwei-blue shadow-[0_0.25rem_0.75rem_rgba(22,24,69,0.15)] transition-opacity ${side === "left" ? "left-3" : "right-3"} ${hidden ? "pointer-events-none opacity-0" : "opacity-100"}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-[1.125rem]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={side === "left" ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} />
      </svg>
    </button>
  );
}

/** Small magnifier in the photo's corner, so people know it zooms. */
export function ZoomBadge() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute bottom-3 right-3 flex size-9 items-center justify-center rounded-full bg-onwei-beige/90 text-onwei-blue shadow-[0_0.25rem_0.75rem_rgba(22,24,69,0.15)]"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-[1.125rem]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      >
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m15.5 15.5 5 5M10.5 8v5M8 10.5h5" />
      </svg>
    </span>
  );
}
