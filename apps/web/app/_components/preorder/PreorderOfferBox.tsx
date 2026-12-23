"use client";

import type { PreorderPublicStatus } from "@onwei/core";
import { offerCopy } from "./offerCopy";
import { isOnPreorder, usePreorderStatus } from "./usePreorderStatus";

// The purple pre-order box under the price on the product page (client's own
// design and HTML, 2026-12-22; replaces the navy banner that sat under the
// header). Its words fill in from the live lap (see offerCopy). Only on
// products in the pre-order campaign, while a lap is running.

export function PreorderOfferBox({
  productId,
  initial = null,
}: {
  productId: string;
  /** The server's answer, so the box is in the first paint. */
  initial?: PreorderPublicStatus | null;
}) {
  const status = usePreorderStatus(initial);
  if (!isOnPreorder(status, productId)) return null;
  const copy = offerCopy(status);
  if (!copy) return null;

  return (
    <div className="relative w-full overflow-hidden rounded-[0.875rem] border-[1.5px] border-[#c9c6ea] bg-[#e6e3f7] px-3.5 pb-2.5 pt-3 text-onwei-blue">
      <Confetti />
      <div className="relative z-[1] flex flex-col">
        <p className="flex items-center gap-2 font-grotesk text-[length:max(0.6875rem,10px)] font-bold uppercase tracking-[0.07em]">
          <LiveDot />
          <span>Pre-orders live</span>
          {copy.until ? (
            <span className="font-normal opacity-60">· {copy.until}</span>
          ) : null}
        </p>
        <p className="mt-1.5 flex items-center gap-2 font-display text-[length:max(1rem,14px)] font-bold leading-[1.2]">
          <BoxIcon />
          <span>
            {copy.percent}
            {copy.gifts ? ` + ${copy.gifts}` : ""}
          </span>
        </p>
        <p className="ml-6 mt-0.5 font-grotesk text-[length:max(0.65625rem,10px)] tracking-[0.04em] opacity-75">
          {copy.changes}
        </p>
      </div>
    </div>
  );
}

/** Green dot with a soft pulse (still when the visitor prefers less motion). */
function LiveDot() {
  return (
    <span className="relative size-2 shrink-0" aria-hidden>
      <span className="absolute inset-0 rounded-full bg-[#5e9e3a] motion-safe:animate-ping" />
      <span className="absolute inset-0 rounded-full bg-[#5e9e3a]" />
    </span>
  );
}

function BoxIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[1.0625rem] shrink-0"
      aria-hidden
    >
      <rect x="3" y="9" width="18" height="12" rx="1.5" />
      <path d="M2 9h20V6H2z" />
      <path d="M12 6v15" />
      <path d="M12 6C10 2 6 2 6.5 4.5S12 6 12 6zM12 6c2-4 6-4 5.5-1.5S12 6 12 6z" />
    </svg>
  );
}

/** Confetti on the right only, behind the words. */
function Confetti() {
  return (
    <svg
      viewBox="0 0 120 80"
      preserveAspectRatio="xMaxYMid slice"
      className="pointer-events-none absolute right-0 top-0 z-0 h-full w-[7.5rem]"
      aria-hidden
    >
      <circle cx="100" cy="72" r="2.4" fill="#9DB84A" />
      <rect
        x="80"
        y="4"
        width="4"
        height="9"
        rx="1"
        fill="#8E94C9"
        transform="rotate(-25 82 8)"
      />
      <circle cx="108" cy="14" r="2" fill="#151745" />
      <rect
        x="96"
        y="26"
        width="4"
        height="8"
        rx="1"
        fill="#D1E292"
        transform="rotate(60 98 30)"
      />
      <circle cx="88" cy="50" r="2.4" fill="#8E94C9" />
      <rect
        x="108"
        y="56"
        width="4"
        height="9"
        rx="1"
        fill="#151745"
        transform="rotate(20 110 60)"
      />
    </svg>
  );
}
