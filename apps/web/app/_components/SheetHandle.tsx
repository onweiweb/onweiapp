"use client";

import { useRef, type RefObject } from "react";

// The grab handle on phone pop-ups and drawers (owner, 2026-12-11: one
// minimise/close feel for every overlay). Drag it down and the panel follows
// the finger; let go past CLOSE_AFTER_PX (or with a quick flick) and it
// closes, otherwise it springs back. Only the handle starts a drag, so the
// panel's own content still scrolls normally. Hidden on computers, where the
// close button and clicking outside do the job.

const CLOSE_AFTER_PX = 90;
const FLICK_PX_PER_MS = 0.6;

export function SheetHandle({
  panelRef,
  onClose,
  label = "Close",
  className = "",
}: {
  /** The element that moves with the finger (the sheet or drawer). */
  panelRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  label?: string;
  className?: string;
}) {
  const start = useRef<{ y: number; t: number } | null>(null);
  const dy = useRef(0);

  function setOffset(px: number, animate: boolean) {
    const panel = panelRef.current;
    if (!panel) return;
    panel.style.transition = animate ? "translate 200ms ease-out" : "none";
    panel.style.translate = px ? `0 ${px}px` : "";
  }

  return (
    <button
      type="button"
      aria-label={label}
      // A plain tap closes too; a drag already decided on release.
      onClick={() => {
        if (dy.current > 5) return;
        onClose();
      }}
      onPointerDown={(event) => {
        dy.current = 0;
        if (event.pointerType === "mouse") return;
        start.current = { y: event.clientY, t: performance.now() };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!start.current) return;
        dy.current = Math.max(0, event.clientY - start.current.y);
        setOffset(dy.current, false);
      }}
      onPointerUp={(event) => {
        const began = start.current;
        start.current = null;
        if (!began) return;
        const moved = dy.current;
        const speed = moved / Math.max(1, performance.now() - began.t);
        if (moved > CLOSE_AFTER_PX || (moved > 20 && speed > FLICK_PX_PER_MS)) {
          event.preventDefault();
          setOffset(0, false);
          onClose();
        } else {
          setOffset(0, true);
        }
      }}
      onPointerCancel={() => {
        start.current = null;
        setOffset(0, true);
      }}
      style={{ touchAction: "none" }}
      className={`flex w-full shrink-0 cursor-grab justify-center py-2.5 desk:hidden ${className}`}
    >
      <span className="h-1.5 w-12 rounded-full bg-current opacity-30" />
    </button>
  );
}
