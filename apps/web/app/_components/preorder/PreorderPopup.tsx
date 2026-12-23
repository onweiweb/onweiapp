"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import Image from "@/_components/ScaledImage";
import { track } from "../../../lib/analytics/track";
import { offerCopy } from "./offerCopy";
import { usePreorderStatus } from "./usePreorderStatus";

// The launch pop-up while pre-orders are live, in the client's simpler design
// (Onwei_PreOrder_Popup.html, client feedback 2026-12-22): the offer, the Wei
// Box photo and Pre-order now, filled in from the laps by `offerCopy`. Onwei's
// own fonts. Shown once per visit, and not once something is in the bag.
export const PREORDER_POPUP_SEEN = "onwei_preorder_popup_seen";
const DISMISS_EVENT = "onwei:preorder-popup-dismiss";

/**
 * The shopper has started shopping (added to the bag): the launch pop-up
 * shouldn't open on top of the bag, now or later this visit.
 */
export function dismissPreorderPopup() {
  try {
    sessionStorage.setItem(PREORDER_POPUP_SEEN, "1");
  } catch {
    // Private mode: the event below still closes it for this page.
  }
  window.dispatchEvent(new Event(DISMISS_EVENT));
}
const SKIP_PREFIXES = [
  "/ontheway",
  "/insider",
  "/privacy",
  "/terms",
  "/checkout",
  "/preorder",
  "/account",
  "/login",
];

// The client's confetti, placed on a 500 x 880 card: left and top as a share
// of the card so it stays put at any size. [left, top, size, color, rotate]
// (rotate set means a strip, else a dot).
const CONFETTI: [number, number, number, string, number | null][] = [
  // The first three sit a little lower than the client's so they clear the
  // "Pre-orders live" line when its date runs longer.
  [359, 85, 6, "#8E94C9", 12],
  [378, 91, 6, "#151745", 129],
  [338, 93, 7, "#8E94C9", null],
  [54, 266, 6, "#151745", 146],
  [79, 279, 9, "#151745", null],
  [45, 468, 9, "#151745", null],
  [73, 367, 9, "#ffffff", null],
  [57, 303, 7, "#8E94C9", null],
  [68, 401, 6, "#ffffff", 114],
  [487, 244, 7, "#9DB84A", null],
  [483, 358, 9, "#8E94C9", null],
  [439, 331, 7, "#9DB84A", null],
  [476, 554, 7, "#9DB84A", null],
  [468, 316, 9, "#151745", null],
  [467, 533, 9, "#ffffff", null],
  [407, 605, 7, "#151745", null],
  [464, 616, 6, "#9DB84A", 20],
  [430, 611, 9, "#8E94C9", null],
  [345, 838, 7, "#8E94C9", null],
  [58, 821, 6, "#8E94C9", 59],
  [402, 822, 6, "#ffffff", 1],
  [266, 830, 7, "#ffffff", null],
  [230, 835, 6, "#8E94C9", 143],
];

export function PreorderPopup() {
  const status = usePreorderStatus();
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const skip = SKIP_PREFIXES.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (skip || !status?.live) return;
    if (/bot|crawl|spider/i.test(navigator.userAgent)) return;
    try {
      if (sessionStorage.getItem(PREORDER_POPUP_SEEN)) return;
    } catch {
      return;
    }
    const timer = setInterval(() => {
      try {
        if (sessionStorage.getItem(PREORDER_POPUP_SEEN)) {
          clearInterval(timer);
          return;
        }
      } catch {
        // Keep going: it only shows once on this page anyway.
      }
      if (document.querySelector('[role="dialog"]')) return;
      clearInterval(timer);
      setVisible(true);
      track("preorder_popup_shown", {
        tier: status.tiers[status.liveIndex]?.label ?? "",
      });
    }, 1500);
    return () => clearInterval(timer);
  }, [skip, status]);

  function close() {
    setVisible(false);
    try {
      sessionStorage.setItem(PREORDER_POPUP_SEEN, "1");
    } catch {
      // Private mode: it just shows again next page.
    }
  }

  useEffect(() => {
    const onDismiss = () => setVisible(false);
    window.addEventListener(DISMISS_EVENT, onDismiss);
    return () => window.removeEventListener(DISMISS_EVENT, onDismiss);
  }, []);

  useEffect(() => {
    if (!visible) return;
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const copy = offerCopy(status);
  if (!visible || !copy) return null;
  return (
    <div
      className="popup-backdrop-in fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(21,23,69,0.55)] p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="popup-panel-in relative w-full max-w-[31.25rem] rounded-[1.875rem] bg-[#EEEC93] px-6 pb-6 pt-5 text-onwei-blue outline-none desk:px-10 desk:pb-10 desk:pt-[2.125rem] desk:[@media(max-height:900px)]:scale-[0.92]"
      >
        {CONFETTI.map(([left, top, size, color, rotate], i) => (
          <span
            key={i}
            aria-hidden
            className="pointer-events-none absolute"
            style={{
              left: `${(left / 500) * 100}%`,
              top: `${(top / 880) * 100}%`,
              width: `${size / 16}rem`,
              height: `${(rotate === null ? size : 15) / 16}rem`,
              borderRadius: rotate === null ? "50%" : "0.125rem",
              background: color,
              transform: rotate === null ? undefined : `rotate(${rotate}deg)`,
            }}
          />
        ))}
        <Image
          src="/images/preorder/player-swing.png"
          alt=""
          width={80}
          height={143.6}
          aria-hidden
          className="pointer-events-none absolute right-4 top-12 h-auto w-[3.75rem] desk:right-5 desk:top-[3.875rem] desk:w-[5rem]"
        />

        <div className="relative z-[2] flex items-center justify-between">
          <p className="flex min-w-0 items-center gap-2 whitespace-nowrap font-grotesk text-[length:max(0.6875rem,10px)] font-bold uppercase tracking-[0.1em] desk:gap-[0.6875rem] desk:text-[length:max(0.875rem,11px)] desk:tracking-[0.14em]">
            <span
              aria-hidden
              className="size-[0.5625rem] shrink-0 rounded-full bg-[#5E9E3A] shadow-[0_0_0_0.3125rem_rgba(94,158,58,0.2)] motion-safe:animate-pulse"
            />
            <span>Pre-orders live</span>
            {copy.until ? (
              <span className="font-normal opacity-65 desk:tracking-[0.1em]">
                · {copy.until}
              </span>
            ) : null}
          </p>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="-mr-2 flex size-10 items-center justify-center rounded-full"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.4}
              aria-hidden
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <h2
          id={titleId}
          className="relative z-[2] mt-4 font-display text-[length:max(2rem,26px)] font-extrabold leading-[1.08] tracking-[-0.02em] desk:mt-7 desk:text-[length:max(2.5rem,28px)]"
        >
          You&apos;re invited
          <br />
          to our launch!
        </h2>

        <Image
          src="/images/preorder/wei-box.jpg"
          alt="Play your Wei Box: tote bag, cap, squish sip bottle, socks, stickers and card"
          width={310}
          height={387.5}
          className="relative z-[2] mx-auto mt-4 h-auto max-h-[34dvh] w-auto rounded-[1.125rem] desk:mt-7 desk:max-h-[40dvh]"
        />

        <div className="relative mt-5 desk:mt-[1.875rem]">
          <p className="relative z-[2] font-display text-[length:max(1.5rem,20px)] font-extrabold leading-[1.22] tracking-[-0.01em] desk:text-[length:max(1.75rem,22px)]">
            <em className="rounded-[0.4375rem] bg-onwei-blue px-2 not-italic text-[#EFEC85]">
              {copy.percent}
            </em>
            {copy.gifts ? ` + ${copy.gifts}` : null}
            <br />
            with every pre-order
          </p>
          <p className="relative z-[2] mt-2 font-grotesk text-[length:max(0.8125rem,11px)] opacity-75 desk:text-[length:max(0.875rem,11px)]">
            {copy.changes}
          </p>
          <Image
            src="/images/preorder/yoga-split.png"
            alt=""
            width={132}
            height={71.3}
            aria-hidden
            className="pointer-events-none absolute -bottom-6 -right-2 z-[3] h-auto w-[5.5rem] desk:-bottom-[1.2rem] desk:-right-5 desk:w-[8.25rem]"
          />
        </div>

        <Link
          href="/collection/all"
          onClick={close}
          className="ui-btn relative z-[2] mt-6 flex h-[3.25rem] w-full items-center justify-center rounded-full bg-onwei-blue font-display text-[length:max(1.1875rem,15px)] font-extrabold text-white desk:mt-[1.875rem] desk:h-[3.625rem]"
        >
          Pre-order now
        </Link>
      </div>
    </div>
  );
}
