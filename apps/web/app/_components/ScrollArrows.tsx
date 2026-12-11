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
    const first = row.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    // About one card; rows made of one wide block (the comparison table)
    // move most of a screen instead.
    const step =
      first && first.offsetWidth < row.clientWidth
        ? first.offsetWidth + gap
        : row.clientWidth * 0.8;
    row.scrollBy({ left: direction * step, behavior: "smooth" });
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
