"use client";

import { useRef, type ComponentPropsWithoutRef } from "react";

// The round chevron tab used to fold and close panels (owner, 2026-12-11):
// the bag's summary folds with it, and phone pop-ups close with it. One look
// everywhere. Tap it, or swipe it the way the chevron points.

const SWIPE_PX = 24;

export function EdgeTab({
  pointing,
  label,
  onActivate,
  swipe = true,
  className = "",
  onPointerDown,
  onPointerUp,
  ...rest
}: {
  /** Which way the chevron points: the way the panel will move. */
  pointing: "up" | "down";
  label: string;
  onActivate: () => void;
  /** Off when the parent runs its own drag (pop-ups that follow the finger). */
  swipe?: boolean;
  className?: string;
} & Omit<ComponentPropsWithoutRef<"button">, "onClick" | "type">) {
  const startY = useRef<number | null>(null);
  const swiped = useRef(false);
  return (
    <button
      {...rest}
      type="button"
      aria-label={label}
      onPointerDown={(event) => {
        startY.current = event.clientY;
        swiped.current = false;
        onPointerDown?.(event);
      }}
      onPointerUp={(event) => {
        const start = startY.current;
        startY.current = null;
        onPointerUp?.(event);
        if (!swipe || start === null || event.pointerType === "mouse") return;
        const dy = event.clientY - start;
        if (
          (pointing === "down" && dy > SWIPE_PX) ||
          (pointing === "up" && dy < -SWIPE_PX)
        ) {
          swiped.current = true;
          onActivate();
        }
      }}
      onClick={() => {
        if (swiped.current) return;
        onActivate();
      }}
      className={`flex size-9 items-center justify-center rounded-full border border-current bg-onwei-beige text-onwei-blue shadow-[0_0.25rem_0.75rem_rgba(22,24,69,0.18)] ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className={`size-4 transition-transform duration-200 ${pointing === "up" ? "rotate-180" : ""}`}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        aria-hidden
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>
  );
}
