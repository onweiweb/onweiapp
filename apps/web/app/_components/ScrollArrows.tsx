"use client";

import { useEffect, useState, type RefObject } from "react";

// Two small outline arrows that move a sideways row by about one card, on
// phones only (owner, 2026-12-11: swiping wasn't obvious; computers drag or
// use the trackpad). An arrow fades when there's nothing more that way.
// Point it at the row with `targetRef` (ScrollCarousel) or `targetId` (rows
// drawn on the server).

export function ScrollArrows({
  targetRef,
  targetId,
  className = "",
}: {
  targetRef?: RefObject<HTMLElement | null>;
  targetId?: string;
  className?: string;
}) {
  const [edges, setEdges] = useState({ start: true, end: false, fits: true });

  useEffect(() => {
    const row =
      targetRef?.current ??
      (targetId ? document.getElementById(targetId) : null);
    if (!row) return;
    function measure() {
      if (!row) return;
      const max = row.scrollWidth - row.clientWidth;
      setEdges({
        start: row.scrollLeft <= 2,
        end: row.scrollLeft >= max - 2,
        fits: max <= 2,
      });
    }
    const frame = requestAnimationFrame(measure);
    row.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      row.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [targetRef, targetId]);

  function move(direction: 1 | -1) {
    const row =
      targetRef?.current ??
      (targetId ? document.getElementById(targetId) : null);
    if (!row) return;
    // Each tap brings the next product that's cut off at the edge fully into
    // view, so it always moves at least one whole product (owner,
    // 2026-12-11: moving by the first child's width was too little on some
    // rows). Rows made of one wide block (the comparison table) move most of
    // a screen.
    const box = row.getBoundingClientRect();
    const items = cardsOf(row)
      .map((child) => child.getBoundingClientRect())
      .filter((rect) => rect.width > 0)
      .map((rect) => ({
        left: rect.left - box.left + row.scrollLeft,
        right: rect.right - box.left + row.scrollLeft,
      }));
    const viewLeft = row.scrollLeft;
    const viewRight = viewLeft + row.clientWidth;
    let target: number | null = null;
    if (
      items.length > 1 &&
      items.every((item) => item.right - item.left < row.clientWidth)
    ) {
      if (direction === 1) {
        const next = items.find((item) => item.right > viewRight + 2);
        // Put the cut-off product at the left edge (at least one product on).
        if (next)
          target = Math.max(
            next.left,
            viewLeft + (items[0]!.right - items[0]!.left),
          );
      } else {
        const previous = [...items]
          .reverse()
          .find((item) => item.left < viewLeft - 2);
        // Bring the cut-off product on the left fully in, at the right edge.
        if (previous)
          target = Math.min(
            previous.right - row.clientWidth,
            viewLeft - (items[0]!.right - items[0]!.left),
          );
      }
    }
    if (target === null) target = viewLeft + direction * row.clientWidth * 0.8;
    row.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }

  if (edges.fits) return null;
  const button =
    "flex size-8 items-center justify-center rounded-full border border-current text-onwei-blue transition-opacity disabled:opacity-30";
  return (
    <div className={`flex shrink-0 gap-2 desk:hidden ${className}`}>
      <button
        type="button"
        aria-label="Scroll back"
        disabled={edges.start}
        onClick={() => move(-1)}
        className={button}
      >
        <Chevron left />
      </button>
      <button
        type="button"
        aria-label="Scroll on"
        disabled={edges.end}
        onClick={() => move(1)}
        className={button}
      >
        <Chevron />
      </button>
    </div>
  );
}

/**
 * The row's cards. Wrappers that don't draw a box (display: contents, like
 * the sorting wrapper on collection rows) are looked through, or the row
 * would only move by the gap between cards.
 */
function cardsOf(row: Element): Element[] {
  return [...row.children].flatMap((child) =>
    getComputedStyle(child).display === "contents" ? cardsOf(child) : [child],
  );
}

function Chevron({ left = false }: { left?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`size-4 ${left ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}
