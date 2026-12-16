"use client";

import type { PreorderPublicStatus } from "@onwei/core";
import NextImage from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import Image from "@/_components/ScaledImage";
import { track } from "../../../lib/analytics/track";
import { GiftIcon, LapSteps, giftParts } from "./LapSteps";
import { lapDates, useNow, usePreorderStatus } from "./usePreorderStatus";

// The launch pop-up while pre-orders are live (owner's "PreOrder Popup
// premium" reference, 2026-12-11; replaces the Figma pop-up, which scrolled
// on phones): one screen, a photo, the live lap's offer, a one-line
// countdown, the laps as dots and Pre-order now. Onwei's own fonts. Shown once
// per visit, and not once something is in the bag.
export const PREORDER_POPUP_SEEN = "onwei_preorder_popup_seen";
const DISMISS_EVENT = "onwei:preorder-popup-dismiss";

/** The photo at the top (admin Site photos, "Pre-order pop-up photo"). */
export interface PopupPhoto {
  src: string;
  alt: string;
  /** Tailwind object-position class for the photo's focus. */
  focusClass: string;
}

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

/** "4d 7h 33m" until a time. */
function endsIn(iso: string, now: number): string {
  const ms = Math.max(0, Date.parse(iso) - now);
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`;
}

function Body({
  status,
  photo,
  now,
  onClose,
  titleId,
}: {
  status: PreorderPublicStatus;
  photo: PopupPhoto;
  now: number;
  onClose: () => void;
  titleId: string;
}) {
  const live = status.tiers[status.liveIndex]!;
  const gift = giftParts(live.giftLabel);
  const insiderExtra =
    !live.insidersOnly && status.insiderPercent > 0
      ? status.insiderPercent
      : null;
  const tag = `${live.insidersOnly ? "Insiders only" : live.label} · ${lapDates(live)}`;

  return (
    <div className="relative flex w-full flex-col gap-3 rounded-[1.875rem] bg-onwei-green px-5 pb-5 pt-4 text-onwei-blue desk:w-[34rem] desk:gap-4 desk:rounded-[1.875rem] desk:px-8 desk:pb-7 desk:pt-6">
      <div className="flex items-center justify-between">
        <p className="font-grotesk text-[length:max(0.75rem,11px)] font-bold uppercase tracking-[0.25em]">
          Pre-orders are live
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 flex size-10 items-center justify-center rounded-full"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            aria-hidden
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <div className="relative">
        <div className="relative aspect-[16/9] max-h-[22dvh] w-full overflow-hidden rounded-[1.25rem] bg-onwei-beige desk:max-h-[30dvh]">
          <NextImage
            src={photo.src}
            alt={photo.alt}
            fill
            sizes="(min-width: 768px) 544px, 92vw"
            className={`object-cover ${photo.focusClass}`}
            priority
          />
        </div>
        <Image
          src="/images/preorder/player.svg"
          alt=""
          width={84}
          height={100}
          aria-hidden
          className="pointer-events-none absolute -bottom-6 right-2 h-auto w-[4.5rem] desk:w-[5.5rem]"
        />
      </div>

      <div className="flex flex-col gap-1">
        <h2
          id={titleId}
          className="font-display text-[length:max(2rem,26px)] font-bold leading-[0.95] desk:text-[length:max(2.5rem,28px)]"
        >
          You&apos;re invited
          <br />
          to our launch!
        </h2>
        <p className="font-grotesk text-[length:max(0.8125rem,11px)]">
          PS - these savings won&apos;t come around again.
        </p>
      </div>

      <div className="relative mt-2">
        {insiderExtra ? (
          <span className="absolute -top-4 right-3 z-10 flex rotate-[2deg] items-center gap-2 rounded-md bg-onwei-purple px-3 py-1 text-onwei-blue shadow-[0_0.25rem_0.75rem_rgba(22,24,69,0.25)]">
            <span className="font-grotesk text-[length:max(0.625rem,9px)] font-bold uppercase leading-tight tracking-[0.08em]">
              Insiders
              <br />
              only
            </span>
            <span className="font-display text-[length:max(1rem,13px)] font-bold uppercase leading-none">
              +{insiderExtra}% extra discount
            </span>
          </span>
        ) : null}
        {/* The sticker hangs about 1.25rem into the card: extra room on top
            keeps it off the lap line (it covered "Tier 1" on phones). */}
        <div
          className={`flex items-center gap-4 rounded-[1.25rem] bg-onwei-blue px-4 pb-4 text-onwei-beige desk:px-6 ${insiderExtra ? "pt-[2.25rem]" : "pt-4"}`}
        >
          <GiftIcon className="size-10 shrink-0 text-onwei-green desk:size-12" />
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="w-fit rounded-md bg-onwei-green px-2 py-0.5 font-grotesk text-[length:max(0.6875rem,10px)] font-bold uppercase tracking-[0.12em] text-onwei-blue">
              {tag}
            </span>
            <p className="font-display text-[length:max(1.5rem,19px)] font-bold leading-none text-onwei-green desk:text-[length:max(1.875rem,22px)]">
              {live.percent}% off
              {gift ? (
                <span className="font-medium text-onwei-beige">
                  {" "}
                  + {gift.text}
                </span>
              ) : null}
            </p>
            {gift?.worth ? (
              <p className="font-grotesk text-[length:max(0.75rem,11px)] text-onwei-beige/80">
                {gift.worth}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <p className="text-center font-grotesk text-[length:max(0.9375rem,13px)] font-bold tracking-[0.06em]">
        Ends in {endsIn(live.endsAt, now)}
      </p>

      <LapSteps
        tiers={status.tiers}
        liveIndex={status.liveIndex}
        variant="popup"
      />

      <Link
        href="/collection/all"
        onClick={onClose}
        className="ui-btn mt-1 flex h-12 w-full items-center justify-center rounded-full bg-onwei-blue font-display text-[length:max(1.0625rem,14px)] font-bold text-onwei-beige desk:h-14"
      >
        Pre-order now
      </Link>
    </div>
  );
}

export function PreorderPopup({ photo }: { photo: PopupPhoto }) {
  const status = usePreorderStatus();
  const pathname = usePathname();
  const now = useNow(30_000);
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

  if (!visible || !status?.live || !status.tiers[status.liveIndex]) return null;
  return (
    <div
      className="popup-backdrop-in fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(22,24,69,0.62)] p-3 desk:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      {/* The confetti from the Figma pop-up, on the dimmed page either side
          (owner, 2026-12-11: keep it). */}
      <Image
        src="/images/preorder/confetti-left.svg"
        alt=""
        width={277.6}
        height={926.873}
        aria-hidden
        className="pointer-events-none absolute left-0 top-[0.8125rem] hidden desk:block"
      />
      <Image
        src="/images/preorder/confetti-right.svg"
        alt=""
        width={291.909}
        height={955.7}
        aria-hidden
        className="pointer-events-none absolute right-[0.9375rem] top-[0.1875rem] hidden desk:block"
      />
      <Image
        src="/images/preorder/confetti-left-mobile.svg"
        alt=""
        width={47.365}
        height={716.442}
        aria-hidden
        className="pointer-events-none absolute left-[-1.0625rem] top-[7.9375rem] desk:hidden"
      />
      <Image
        src="/images/preorder/confetti-right-mobile.svg"
        alt=""
        width={35.815}
        height={593.557}
        aria-hidden
        className="pointer-events-none absolute right-[0.125rem] top-[14.375rem] desk:hidden"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="popup-panel-in relative z-10 w-full outline-none desk:w-auto"
      >
        <Body
          status={status}
          photo={photo}
          now={now}
          onClose={close}
          titleId={titleId}
        />
      </div>
    </div>
  );
}
