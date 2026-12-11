"use client";

import type { PreorderPublicStatus } from "@onwei/core";

import type { PreorderPublicTier } from "@onwei/core";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import Image from "@/_components/ScaledImage";
import { track } from "../../../lib/analytics/track";
import { lapDates, usePreorderStatus } from "./usePreorderStatus";

// Figma "Pre-order banner_draft 2" (1257:7003): sits directly under the site
// header and stays pinned to the top while scrolling. One card per tier:
// the live one green, upcoming ones purple with a lock, finished ones navy
// with a white outline and the percentage struck through. The whole banner
// links to the shop. Mobile: one compact line with the live lap only.

function offerText(tier: PreorderPublicTier): string {
  const off = tier.insidersOnly ? "off for Insiders" : "off";
  return tier.giftLabel ? `${off} + ${tier.giftLabel.toLowerCase()}` : off;
}

// Owner, 2026-12-10: each lap shows its dates, not a countdown.
function statusText(tier: PreorderPublicTier): string {
  if (tier.state === "CLOSED") return "Closed";
  return lapDates(tier);
}

function LapCard({
  tier,
  status,
  mobile,
}: {
  tier: PreorderPublicTier;
  status: string;
  mobile: boolean;
}) {
  const closed = tier.state === "CLOSED";
  const live = tier.state === "LIVE";
  const box = closed
    ? "border border-onwei-white bg-onwei-blue text-onwei-white"
    : live
      ? "bg-onwei-green text-onwei-blue"
      : "bg-onwei-purple text-onwei-blue";
  const size = mobile
    ? "w-[12.25rem] shrink-0 gap-[0.375rem] rounded-[0.875rem] p-3"
    : "min-w-0 flex-1 gap-2 rounded-[1.125rem] px-4 py-[0.875rem]";
  return (
    <div className={`flex flex-col items-start ${box} ${size}`}>
      <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p
          className={`whitespace-nowrap font-display font-semibold uppercase ${mobile ? "text-[length:max(0.75rem,11px)]" : "text-[length:max(0.875rem,11px)]"}`}
        >
          {tier.label}
        </p>
        <span
          className={`flex shrink-0 items-center gap-[0.3125rem] rounded-full px-[0.625rem] ${mobile ? "py-[0.1875rem]" : "py-1"} ${closed ? "border border-onwei-white" : "bg-onwei-blue"}`}
        >
          {live ? (
            <Image
              src="/images/preorder/banner-live-dot.svg"
              alt=""
              width={6}
              height={6}
              aria-hidden
            />
          ) : !closed ? (
            <Image
              src="/images/preorder/banner-lock.svg"
              alt=""
              width={8.5}
              height={10.2}
              aria-hidden
            />
          ) : null}
          <span
            className={`whitespace-nowrap font-grotesk font-medium uppercase text-onwei-white ${mobile ? "text-[length:max(0.5625rem,9px)] tracking-[0.028em]" : "text-[length:max(0.625rem,9px)] tracking-[0.03em]"}`}
          >
            {status}
          </span>
        </span>
      </div>
      <p
        className={`flex items-baseline gap-x-[0.375rem] ${mobile ? "whitespace-nowrap" : "min-w-0 flex-wrap"}`}
      >
        <span
          className={`font-display font-bold leading-[0.95] ${mobile ? "text-[length:max(1.375rem,18px)]" : "text-[length:max(1.875rem,20px)]"} ${closed ? "line-through" : ""}`}
        >
          {tier.percent}%
        </span>
        <span
          className={`font-grotesk ${mobile ? "text-[length:max(0.625rem,9px)]" : "text-[length:max(0.75rem,10px)]"}`}
        >
          {offerText(tier)}
        </span>
      </p>
    </div>
  );
}

const FOLD_KEY = "onwei-preorder-banner-folded";
const FOLD_EVENT = "onwei-preorder-banner-fold";

function readFold(): boolean {
  try {
    return sessionStorage.getItem(FOLD_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribeFold(onChange: () => void) {
  window.addEventListener(FOLD_EVENT, onChange);
  return () => window.removeEventListener(FOLD_EVENT, onChange);
}

export function PreorderBanner({
  initial = null,
}: {
  /** The server's answer, so the banner is in the first paint. */
  initial?: PreorderPublicStatus | null;
}) {
  const status = usePreorderStatus(initial);
  // Shoppers can fold the banner to a thin strip; it stays folded for the
  // visit (owner, 2026-12-11). The server always draws it open.
  const folded = useSyncExternalStore(subscribeFold, readFold, () => false);
  function fold(next: boolean) {
    try {
      if (next) sessionStorage.setItem(FOLD_KEY, "1");
      else sessionStorage.removeItem(FOLD_KEY);
    } catch {
      // Storage blocked: nothing to remember.
    }
    window.dispatchEvent(new Event(FOLD_EVENT));
  }
  if (!status?.live) return null;
  const live = status.tiers[status.liveIndex];
  if (!live) return null;
  const isLast = status.liveIndex === status.tiers.length - 1;
  // Insider week is for Insiders only; the laps after it are open to all.
  const line = live.insidersOnly
    ? "Insider week: only Onwei Insiders can pre-order now. Everyone else, your lap opens next."
    : isLast
      ? "Last lap! Pre-order yours before pre-orders close."
      : "Pre-order yours now. The earlier you move, the more you save.";

  if (folded)
    return (
      <div className="sticky top-0 z-40 w-full bg-onwei-green py-1.5">
        <button
          type="button"
          onClick={() => fold(false)}
          aria-expanded={false}
          className="mx-auto flex w-[calc(100%-2rem)] max-w-[85rem] items-center justify-between gap-3 rounded-full bg-onwei-blue px-4 py-1.5 font-grotesk text-[length:max(0.75rem,11px)] uppercase text-onwei-green desk:w-[calc(100%-5rem)]"
        >
          <span className="truncate">
            <span className="font-bold">Pre-orders are live</span>
            <span className="text-onwei-white"> · {live.label}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-onwei-white">
            Show
            <Chevron down />
          </span>
        </button>
      </div>
    );

  return (
    <div className="sticky top-0 z-40 w-full bg-onwei-green py-2">
      <div className="relative mx-auto w-[calc(100%-2rem)] max-w-[85rem] desk:w-[calc(100%-5rem)]">
        <button
          type="button"
          onClick={() => fold(true)}
          aria-label="Make the pre-order banner smaller"
          aria-expanded
          className="absolute -right-2 -top-2 z-10 flex size-7 items-center justify-center rounded-full border border-onwei-blue bg-onwei-green text-onwei-blue"
        >
          <Chevron />
        </button>
        <Link
          href="/collection/all"
          onClick={() => track("preorder_banner_clicked", { tier: live.label })}
          className="block text-onwei-blue"
          aria-label={`Pre-orders are live. ${line}`}
        >
          {/* Desktop */}
          <div className="hidden items-center gap-6 rounded-[1.75rem] bg-onwei-blue py-[1.125rem] pl-7 pr-6 desk:flex">
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div className="flex items-baseline gap-4 whitespace-nowrap">
                <p className="font-display text-[length:max(1.625rem,18px)] font-bold uppercase leading-none text-onwei-green">
                  Pre-orders are live
                </p>
                <p className="truncate font-grotesk text-[length:max(0.8125rem,11px)] leading-[1.4] text-onwei-white">
                  {line}
                </p>
              </div>
              <div className="flex items-stretch gap-3">
                {status.tiers.map((tier, index) => (
                  <LapCard
                    key={tier.label + index}
                    tier={tier}
                    mobile={false}
                    status={statusText(tier)}
                  />
                ))}
              </div>
            </div>
            <div className="relative h-[7.25rem] w-[5.2115rem] shrink-0">
              <Image
                src="/images/preorder/banner-art.svg"
                alt=""
                width={83.384}
                height={150}
                aria-hidden
                className="absolute left-0 top-[-1.875rem]"
              />
            </div>
          </div>

          {/* Mobile: one compact line (audit 2026-12-10: the full row of lap
            cards took a quarter of a phone screen and scrolled sideways).
            The other laps are on the pop-up and on desktop. */}
          <div className="flex items-center gap-3 rounded-[1.125rem] bg-onwei-blue px-4 py-2.5 desk:hidden">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="font-display text-[length:max(0.9375rem,14px)] font-bold uppercase leading-none text-onwei-green">
                Pre-orders are live
              </p>
              <p className="truncate font-grotesk text-[length:max(0.75rem,11px)] text-onwei-white">
                {live.label}: {live.percent}% {offerText(live)}
              </p>
            </div>
            <span className="flex shrink-0 items-center gap-[0.3125rem] rounded-full bg-onwei-green px-2.5 py-1">
              <Image
                src="/images/preorder/banner-live-dot.svg"
                alt=""
                width={6}
                height={6}
                aria-hidden
              />
              <span className="whitespace-nowrap font-grotesk text-[length:max(0.6875rem,10px)] font-medium uppercase text-onwei-blue">
                {statusText(live)}
              </span>
            </span>
          </div>
        </Link>
      </div>
    </div>
  );
}

function Chevron({ down = false }: { down?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`size-4 ${down ? "" : "rotate-180"}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
