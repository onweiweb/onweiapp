"use client";

import { useEffect, useRef, useState } from "react";
import {
  TransformComponent,
  TransformWrapper,
  type ReactZoomPanPinchRef,
} from "react-zoom-pan-pinch";
import Image from "next/image";

export interface ViewerPhoto {
  url: string;
  alt: string;
}

// Full-screen photo viewer for product and review photos (owner, 2026-12-10;
// no Figma frame, look approved in chat). A native <dialog> opened with
// showModal(), so it sits in the browser's top layer above the sticky header
// and pre-order banner, traps focus and closes on Escape.
//
// Phones: swipe between photos (scroll snap), pinch or double-tap to zoom,
// drag while zoomed, swipe down to close. Computers: arrows and the arrow
// keys move between photos, the wheel or a double-click zooms.
export function PhotoViewer({
  photos,
  startIndex,
  onClose,
}: {
  photos: ViewerPhoto[];
  startIndex: number;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const zoomRefs = useRef<(ReactZoomPanPinchRef | null)[]>([]);
  const [index, setIndex] = useState(startIndex);
  const [zoomed, setZoomed] = useState(false);
  // Swipe-down-to-close: how far the photo has been dragged down.
  const [dragY, setDragY] = useState(0);
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    // Start on the photo that was tapped, without an animated scroll.
    const track = trackRef.current;
    if (track) track.scrollLeft = startIndex * track.clientWidth;
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
    };
  }, [startIndex]);

  function goTo(next: number) {
    const target = Math.max(0, Math.min(photos.length - 1, next));
    zoomRefs.current[index]?.resetTransform(0);
    setZoomed(false);
    const track = trackRef.current;
    if (track) {
      track.scrollTo({ left: target * track.clientWidth, behavior: "smooth" });
    }
    setIndex(target);
  }

  function onScroll() {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const current = Math.round(track.scrollLeft / track.clientWidth);
    if (current !== index) {
      zoomRefs.current[index]?.resetTransform(0);
      setZoomed(false);
      setIndex(current);
    }
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowRight") goTo(index + 1);
    if (event.key === "ArrowLeft") goTo(index - 1);
  }

  function onTouchStart(event: React.TouchEvent) {
    if (zoomed || event.touches.length !== 1) return;
    const touch = event.touches[0]!;
    dragStart.current = { x: touch.clientX, y: touch.clientY };
  }
  function onTouchMove(event: React.TouchEvent) {
    const start = dragStart.current;
    if (!start || zoomed || event.touches.length !== 1) return;
    const touch = event.touches[0]!;
    const dy = touch.clientY - start.y;
    const dx = Math.abs(touch.clientX - start.x);
    // Only a mostly-downward drag closes; sideways is the swipe between photos.
    if (dy > 0 && dy > dx * 1.5) setDragY(dy);
  }
  function onTouchEnd() {
    dragStart.current = null;
    if (dragY > 120) onClose();
    else setDragY(0);
  }

  const multiple = photos.length > 1;

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onKeyDown={onKeyDown}
      aria-label="Photo viewer"
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-[rgba(10,11,32,0.94)]"
    >
      <div
        className="relative flex h-full w-full flex-col"
        style={{
          backgroundColor: `rgba(10,11,32,${Math.max(0, 0.94 - dragY / 400)})`,
        }}
      >
        <div className="flex items-center justify-between px-4 py-3 text-onwei-beige desk:px-8 desk:py-5">
          <p
            className="font-grotesk text-[length:max(0.875rem,12px)]"
            aria-live="polite"
          >
            {multiple ? `${index + 1} / ${photos.length}` : ""}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photos"
            className="flex size-11 items-center justify-center rounded-full bg-onwei-beige/10"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden
              className="size-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div
          ref={trackRef}
          onScroll={onScroll}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          className={`no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory ${zoomed ? "overflow-hidden" : "overflow-x-auto"}`}
          style={{
            transform: dragY ? `translateY(${dragY}px)` : undefined,
            transition: dragY ? "none" : "transform 200ms ease-out",
          }}
        >
          {photos.map((photo, i) => (
            <div
              key={`${photo.url}-${i}`}
              className="relative h-full w-full shrink-0 snap-center"
            >
              <TransformWrapper
                ref={(ref) => {
                  zoomRefs.current[i] = ref;
                }}
                minScale={1}
                maxScale={4}
                doubleClick={{ mode: "toggle", step: 1.5 }}
                wheel={{ step: 0.2 }}
                panning={{ disabled: !zoomed, velocityDisabled: true }}
                onTransform={(_, state) => {
                  if (i === index) setZoomed(state.scale > 1.01);
                }}
              >
                <TransformComponent
                  wrapperStyle={{ width: "100%", height: "100%" }}
                  contentStyle={{ width: "100%", height: "100%" }}
                >
                  <div className="relative h-full w-full">
                    {/* Only the open photo and its neighbours load. */}
                    {Math.abs(i - index) <= 1 ? (
                      <Image
                        src={photo.url}
                        alt={photo.alt}
                        fill
                        sizes="100vw"
                        quality={90}
                        className="object-contain p-4 desk:p-10"
                      />
                    ) : null}
                  </div>
                </TransformComponent>
              </TransformWrapper>
            </div>
          ))}
        </div>

        {multiple ? (
          <>
            <button
              type="button"
              onClick={() => goTo(index - 1)}
              disabled={index === 0}
              aria-label="Previous photo"
              className="absolute left-6 top-1/2 hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-onwei-beige text-onwei-blue disabled:opacity-30 desk:flex"
            >
              <Arrow direction="left" />
            </button>
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              disabled={index === photos.length - 1}
              aria-label="Next photo"
              className="absolute right-6 top-1/2 hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-onwei-beige text-onwei-blue disabled:opacity-30 desk:flex"
            >
              <Arrow direction="right" />
            </button>
            <div className="flex justify-center gap-2 pb-6 pt-3 desk:hidden">
              {photos.map((photo, i) => (
                <span
                  key={`${photo.url}-dot-${i}`}
                  aria-hidden
                  className={`size-2 rounded-full ${i === index ? "bg-onwei-beige" : "bg-onwei-beige/30"}`}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>
    </dialog>
  );
}

function Arrow({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {direction === "right" ? (
        <path d="M3 8h10M9 4l4 4-4 4" />
      ) : (
        <path d="M13 8H3M7 4L3 8l4 4" />
      )}
    </svg>
  );
}
