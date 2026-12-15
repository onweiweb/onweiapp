"use client";

import { useEffect } from "react";

// Click and drag sideways rows with a mouse (owner, 2026-12-11: rows hide
// their scrollbar and a mouse wheel only scrolls up and down, so on a
// computer they couldn't be scrolled at all). One listener for the whole
// site, so every row works, whatever component draws it. Touch and pens
// keep the browser's own swipe. A drag never counts as a click on the card
// under it.

const MOVE_BEFORE_DRAG = 6;

// True for the click that ends a drag. The page-change loader reads it too:
// that click is cancelled, so no page change follows.
let swallowClick = false;
export function isDragReleaseClick(): boolean {
  return swallowClick;
}

function scrollableRow(start: Element | null): HTMLElement | null {
  for (let el = start; el && el !== document.body; el = el.parentElement) {
    if (!(el instanceof HTMLElement)) continue;
    const overflow = getComputedStyle(el).overflowX;
    if (
      (overflow === "auto" || overflow === "scroll") &&
      el.scrollWidth > el.clientWidth + 1
    )
      return el;
  }
  return null;
}

export function DragScroll() {
  useEffect(() => {
    let row: HTMLElement | null = null;
    let startX = 0;
    let startScroll = 0;
    let dragging = false;

    function onPointerDown(event: PointerEvent) {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      const target = event.target as Element;
      // Fields, and the photo viewer's own pan and zoom, keep the mouse.
      if (
        target.closest(
          "input, textarea, select, [contenteditable], [data-no-drag], .react-transform-wrapper",
        )
      )
        return;
      row = scrollableRow(target);
      if (!row) return;
      // Claim the press so the browser doesn't start dragging the photo or
      // link instead (it did when a drag began on a product photo). A plain
      // click still goes through.
      event.preventDefault();
      startX = event.clientX;
      startScroll = row.scrollLeft;
      dragging = false;
    }

    function onPointerMove(event: PointerEvent) {
      if (!row) return;
      const dx = event.clientX - startX;
      if (!dragging) {
        if (Math.abs(dx) < MOVE_BEFORE_DRAG) return;
        dragging = true;
        // Snap points would fight the drag; put them back on release.
        row.style.scrollSnapType = "none";
        row.style.scrollBehavior = "auto";
        document.documentElement.dataset.dragScroll = "";
      }
      row.scrollLeft = startScroll - dx;
      event.preventDefault();
    }

    function onPointerUp() {
      if (!row) return;
      if (dragging) {
        swallowClick = true;
        // Let the click that follows this release go by first.
        setTimeout(() => (swallowClick = false), 0);
        const done = row;
        const left = done.scrollLeft;
        done.style.scrollSnapType = "";
        done.style.scrollBehavior = "";
        // Re-enabling snap can jump; settle on the nearest snap point smoothly.
        done.scrollLeft = left;
        delete document.documentElement.dataset.dragScroll;
      }
      row = null;
      dragging = false;
    }

    function onClick(event: MouseEvent) {
      if (!swallowClick) return;
      event.preventDefault();
      event.stopPropagation();
      swallowClick = false;
    }

    // Stops the browser dragging a photo or link out of a row.
    function onDragStart(event: DragEvent) {
      if (scrollableRow(event.target as Element)) event.preventDefault();
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointermove", onPointerMove, { passive: false });
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
    document.addEventListener("click", onClick, true);
    document.addEventListener("dragstart", onDragStart);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("dragstart", onDragStart);
    };
  }, []);
  return null;
}
