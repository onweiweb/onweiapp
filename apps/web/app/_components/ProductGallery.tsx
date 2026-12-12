"use client";

import { useEffect, useRef, useState } from "react";
import { ProductImage } from "@/_components/ProductImage";
import { PhotoViewer } from "@/_components/PhotoViewer";
import type { ProductImageDTO } from "@onwei/core";
import { track } from "../../lib/analytics/track";

// Figma (frame "PDP_draft 2", node 759:3026 "Img") only specs the static
// layout, 3 thumbnails + 1 large image, with no click/active state
// defined. Clicking a thumbnail swapping it into the main view is standard
// PDP gallery behavior, not literally shown in the file.
//
// Zoom (owner, 2026-12-10, no Figma frame, look approved in chat): on
// computers the big photo magnifies under the mouse; on phones the photos
// swipe sideways with dots (phones had no thumbnails, so only the first
// photo was ever seen). A tap or click opens the full-screen PhotoViewer.
// Phones also get arrows on the photo and a row of photo previews (owner's references,
// 2026-12-12), and photo buttons never shrink when pressed (globals.css), which
// stopped swipes on Android.
const HOVER_SCALE = 2.5;

export function ProductGallery({
  images,
  productName,
  productSlug,
}: {
  images: ProductImageDTO[];
  productName: string;
  productSlug: string;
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
  // Hover magnifier: where the mouse is, as a % of the photo.
  const [lens, setLens] = useState<{ x: number; y: number } | null>(null);
  const selected = images[selectedIndex] ?? null;
  const thumbnails = images
    .map((image, index) => ({ image, index }))
    .filter(({ index }) => index !== selectedIndex);
  const photos = images.map((image) => ({
    url: image.url,
    alt: image.altText ?? productName,
  }));

  function openViewer(index: number) {
    if (images.length === 0) return;
    setLens(null);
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

  function onMouseMove(event: React.MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    setLens({
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
    });
  }

  return (
    <div className="flex w-full gap-4 desk:sticky desk:top-28 desk:w-[53.375rem] desk:shrink-0 desk:self-start">
      {thumbnails.length > 0 ? (
        <div className="hidden h-[44.1875rem] w-[12.625rem] flex-col gap-4 desk:flex">
          {thumbnails.map(({ image, index }) => (
            <button
              key={index}
              type="button"
              onClick={() => setSelectedIndex(index)}
              aria-label={`Show image ${index + 1} of ${images.length}`}
              className="relative min-h-0 w-full flex-1 overflow-hidden rounded-[1.25rem] bg-[#f0e9da]"
            >
              <ProductImage
                src={image.url}
                alt={image.altText ?? productName}
                fill
                sizes="202px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}

      {/* Computers: one big photo, magnified under the mouse. */}
      <button
        type="button"
        onClick={() => openViewer(selectedIndex)}
        onMouseMove={onMouseMove}
        onMouseLeave={() => setLens(null)}
        disabled={images.length === 0}
        aria-label={`Zoom in on ${productName}`}
        className={`relative hidden aspect-square w-full cursor-zoom-in overflow-hidden rounded-[1.875rem] border border-onwei-blue bg-[#f0e9da] disabled:cursor-default desk:block desk:h-[44.1875rem] ${thumbnails.length > 0 ? "desk:w-[39.75rem]" : "desk:w-full"}`}
      >
        <div
          className="absolute inset-0 transition-transform duration-150 ease-out"
          style={
            lens
              ? {
                  transform: `scale(${HOVER_SCALE})`,
                  transformOrigin: `${lens.x}% ${lens.y}%`,
                }
              : undefined
          }
        >
          <ProductImage
            src={selected?.url}
            alt={selected?.altText ?? productName}
            fill
            sizes="(min-width: 768px) 1600px, 100vw"
            className="object-contain p-4"
          />
        </div>
        {images.length > 0 ? <ZoomBadge /> : null}
      </button>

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
                  // In a sideways row, so lazy loading would never fire.
                  loading="eager"
                  className="object-contain p-6"
                />
                {image ? <ZoomBadge /> : null}
              </button>
            ))}
          </div>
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
