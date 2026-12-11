"use client";

import type { PreorderPublicStatus, PreorderPublicTier } from "@onwei/core";
import { useEffect, useState } from "react";

// One request per page load, shared by the banner, pop-up and Pre-order
// buttons. Null until it has loaded (nothing pre-order shows until then).
let pending: Promise<PreorderPublicStatus | null> | null = null;

const NOT_LIVE: PreorderPublicStatus = {
  state: "LIVE",
  live: false,
  opensAt: null,
  productIds: [],
  tiers: [],
  liveIndex: -1,
  day: 0,
  totalDays: 0,
  endsAt: null,
  expectedShipDate: null,
  insiderPercent: 0,
};

function load(): Promise<PreorderPublicStatus | null> {
  // A failed request counts as "not live" so the normal pop-up still shows.
  pending ??= fetch("/api/preorder/status")
    .then((r) =>
      r.ok ? (r.json() as Promise<PreorderPublicStatus>) : NOT_LIVE,
    )
    .catch(() => NOT_LIVE);
  return pending;
}

/**
 * `initial` is the server's answer (SiteHeader passes it to the banner) so the
 * banner is there from the first paint; the browser still refreshes it.
 */
export function usePreorderStatus(
  initial: PreorderPublicStatus | null = null,
): PreorderPublicStatus | null {
  const [status, setStatus] = useState<PreorderPublicStatus | null>(initial);
  useEffect(() => {
    let alive = true;
    void load().then((s) => {
      if (alive) setStatus(s);
    });
    return () => {
      alive = false;
    };
  }, []);
  return status;
}

/** True when this product can be pre-ordered right now. */
export function isOnPreorder(
  status: PreorderPublicStatus | null,
  productId: string | undefined,
): boolean {
  return Boolean(
    status?.live && productId && status.productIds.includes(productId),
  );
}

/**
 * What a product's buy button does right now. LOADING until the status is
 * known, so a click can never land in the wrong mode.
 * - SHOP: normal add to bag.
 * - PREORDER: pre-order is open for this product: Insiders put it in the
 *   bag and pay in full; everyone else gets the "join the Insiders" pop-up.
 * - SOON / CLOSED: on the campaign, but no lap is running.
 * - LAUNCH: pre-order mode, not on the campaign: waits for launch.
 */
export type BuyMode =
  "LOADING" | "SHOP" | "PREORDER" | "SOON" | "CLOSED" | "LAUNCH";

export function buyModeFor(
  status: PreorderPublicStatus | null,
  productId: string | undefined,
): BuyMode {
  if (!status) return "LOADING";
  if (!status.state.startsWith("PREORDER_")) return "SHOP";
  const onCampaign = Boolean(
    productId && status.productIds.includes(productId),
  );
  if (!onCampaign) return "LAUNCH";
  if (status.state === "PREORDER_OPEN") return "PREORDER";
  if (status.state === "PREORDER_SOON") return "SOON";
  return "CLOSED";
}

/** Button and note text for the modes that can't buy or pre-order. */
export function waitingCopy(
  mode: "SOON" | "CLOSED" | "LAUNCH",
  opensAt: string | null,
): { button: string; note: string } {
  if (mode === "SOON") {
    const date = opensAt
      ? new Date(opensAt).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          timeZone: "Asia/Kolkata",
        })
      : null;
    return {
      button: date ? `pre-orders open ${date}` : "pre-orders open soon",
      note: "Insiders can pre-order this as soon as pre-orders open.",
    };
  }
  if (mode === "CLOSED")
    return {
      button: "pre-orders closed",
      note: "Pre-orders have closed. This opens again at launch.",
    };
  return {
    button: "available at launch",
    note: "We're taking pre-orders right now. This one opens at launch.",
  };
}

/** "4d 10h", "10h 47m" or "47m" until a time. */
export function timeLeft(iso: string, now: number): string {
  const ms = Math.max(0, Date.parse(iso) - now);
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/** Ticks once a second (or every `ms`) for countdowns. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}

const DAY_MONTH = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

/** The lap's dates in India time, e.g. "12–17 Dec" or "28 Dec – 2 Jan". */
export function lapDates(
  tier: Pick<PreorderPublicTier, "startsAt" | "endsAt">,
): string {
  const first = new Date(tier.startsAt);
  // endsAt is the moment the next lap starts, so the last day is just before.
  const last = new Date(Math.max(first.getTime(), Date.parse(tier.endsAt) - 1));
  const a = DAY_MONTH.formatToParts(first);
  const b = DAY_MONTH.formatToParts(last);
  const part = (parts: Intl.DateTimeFormatPart[], type: string) =>
    parts.find((x) => x.type === type)?.value ?? "";
  const [d1, m1, d2, m2] = [
    part(a, "day"),
    part(a, "month"),
    part(b, "day"),
    part(b, "month"),
  ];
  if (d1 === d2 && m1 === m2) return `${d1} ${m1}`;
  if (m1 === m2) return `${d1}–${d2} ${m1}`;
  return `${d1} ${m1} – ${d2} ${m2}`;
}
