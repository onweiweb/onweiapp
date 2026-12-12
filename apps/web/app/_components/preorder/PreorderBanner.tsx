"use client";

import type { PreorderPublicStatus } from "@onwei/core";
import Link from "next/link";
import { track } from "../../../lib/analytics/track";
import { GiftIcon, LapSteps, giftParts } from "./LapSteps";
import { lapDates, usePreorderStatus } from "./usePreorderStatus";

// The slim pre-order ribbon (owner's "StickyRibbon slim v2" reference,
// 2026-12-11; replaces the Figma lap cards, which were too tall): under the
// header, pinned while scrolling. Left: the live lap's offer, and "+N% extra
// for Insiders" in laps open to everyone. Right: the lap's dates and the laps
// as dots with each lap's start day and % off (on phones in a row of their
// own under the offer, owner 2026-12-12). Onwei's own fonts, no green dot. Tapping it opens the shop.

export function PreorderBanner({
  initial = null,
}: {
  /** The server's answer, so the banner is in the first paint. */
  initial?: PreorderPublicStatus | null;
}) {
  const status = usePreorderStatus(initial);
  if (!status?.live) return null;
  const live = status.tiers[status.liveIndex];
  if (!live) return null;
  const gift = giftParts(live.giftLabel);
  const insiderExtra =
    !live.insidersOnly && status.insiderPercent > 0
      ? status.insiderPercent
      : null;
  const offer = `${live.percent}% off${gift ? ` + ${gift.text}` : ""}${live.insidersOnly ? " for Insiders" : ""}`;

  return (
    <div className="sticky top-0 z-40 w-full bg-onwei-green py-2">
      <Link
        href="/collection/all"
        onClick={() => track("preorder_banner_clicked", { tier: live.label })}
        aria-label={`Pre-orders are live. ${live.label}, ${lapDates(live)}: ${offer}.${insiderExtra ? ` Insiders get ${insiderExtra}% extra.` : ""}`}
        className="mx-auto flex w-[calc(100%-2rem)] max-w-[85rem] flex-col gap-2.5 desk:flex-row desk:items-center desk:justify-between rounded-[1.25rem] bg-onwei-blue px-4 py-2.5 text-onwei-beige desk:w-[calc(100%-5rem)] desk:gap-8 desk:rounded-[1.75rem] desk:px-7 desk:py-3.5"
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className="whitespace-nowrap font-grotesk text-[length:max(0.6875rem,10px)] uppercase tracking-[0.1em] text-onwei-green desk:tracking-[0.2em]">
            Pre-orders live
            <span className="normal-case text-onwei-beige/70 desk:hidden">
              {" "}
              · {lapDates(live)}
            </span>
          </span>
          <span className="flex min-w-0 items-center gap-2">
            <GiftIcon className="size-5 shrink-0 text-onwei-green desk:size-7" />
            <span className="truncate font-display text-[length:max(1.0625rem,15px)] font-bold leading-none desk:text-[length:max(1.5rem,18px)]">
              <span className="text-onwei-green">{live.percent}% off</span>
              {gift ? (
                <span className="font-medium"> + {gift.text}</span>
              ) : null}
            </span>
          </span>
          {insiderExtra ? (
            <span className="w-fit rounded-md bg-onwei-purple px-2 py-0.5 font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue">
              +{insiderExtra}% extra for Insiders
            </span>
          ) : null}
        </span>

        <span className="hidden shrink-0 flex-col items-end gap-1.5 desk:flex">
          <span className="font-display text-[length:max(1.125rem,14px)] font-bold">
            {lapDates(live)}
          </span>
          <span className="block w-[22rem]">
            <LapSteps
              tiers={status.tiers}
              liveIndex={status.liveIndex}
              variant="ribbon"
            />
          </span>
        </span>

        {/* Phones: the laps get their own row with each start day and % off. */}
        <span className="block w-full desk:hidden">
          <LapSteps
            tiers={status.tiers}
            liveIndex={status.liveIndex}
            variant="ribbon"
          />
        </span>
      </Link>
    </div>
  );
}
