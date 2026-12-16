"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CONSENT_EVENT,
  readCookieChoice,
  resetCookieChoice,
  saveCookieChoice,
} from "../../lib/analytics/consent";
import { track } from "../../lib/analytics/track";

/**
 * Cookie choice bar (owner-approved layout, 2026-11-30: thin bar fixed at the
 * bottom, site tokens, no Figma frame). Shows until the visitor chooses. The
 * Meta pixel is on unless they tap "Decline" (owner, 2026-12-04).
 */
export function CookieBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sync = () => setOpen(readCookieChoice() === null);
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    return () => window.removeEventListener(CONSENT_EVENT, sync);
  }, []);

  if (!open) return null;
  return (
    <div
      role="region"
      aria-label="Cookie choice"
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-onwei-blue bg-onwei-beige px-4 py-3 desk:px-11"
    >
      <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-3 desk:flex-row desk:items-center desk:justify-between desk:gap-8">
        <p className="font-grotesk text-[length:max(0.8125rem,12px)] leading-[1.4] text-onwei-blue">
          We use cookies to measure our ads and see what works. Tap Decline if
          you&apos;d rather we didn&apos;t.{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            Privacy Policy
          </Link>
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => {
              saveCookieChoice("denied");
              track("cookie_choice", { choice: "declined" });
            }}
            className="flex h-10 flex-1 items-center justify-center rounded-full border border-onwei-blue px-6 font-grotesk text-[length:max(0.8125rem,12px)] uppercase tracking-[0.04em] text-onwei-blue desk:flex-none"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => {
              saveCookieChoice("granted");
              track("cookie_choice", { choice: "accepted" });
            }}
            className="flex h-10 flex-1 items-center justify-center rounded-full bg-onwei-blue px-6 font-grotesk text-[length:max(0.8125rem,12px)] uppercase tracking-[0.04em] text-onwei-green desk:flex-none"
          >
            Okay
          </button>
        </div>
      </div>
    </div>
  );
}

/** "Change cookie choice" link for the privacy page: shows the bar again. */
export function CookieChoiceLink() {
  return (
    <button
      type="button"
      onClick={resetCookieChoice}
      className="w-fit font-grotesk text-[length:max(1rem,11px)] text-onwei-blue underline underline-offset-2"
    >
      Change your cookie choice
    </button>
  );
}
