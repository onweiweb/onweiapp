"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  CONSENT_EVENT,
  readCookieChoice,
  resetCookieChoice,
  saveCookieChoice,
} from "../../lib/analytics/consent";
import { track } from "../../lib/analytics/track";

/**
 * Cookie choice (owner-approved, 2026-11-30; compact since 2026-12-23: the
 * old bar covered the bag's pay button and the product page's pinned bar).
 * Phones: one short line pinned at the bottom. Desktop: a small card in the
 * bottom-left corner. Stays out of the way while the bag or a pop-up is open
 * and on checkout, and comes back after if they still haven't chosen. The
 * Meta pixel is on unless they tap "Decline" (owner, 2026-12-04).
 */
export function CookieBanner() {
  const [undecided, setUndecided] = useState(false);
  const [covered, setCovered] = useState(false);
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement>(null);
  const show = undecided && !covered && !pathname.startsWith("/checkout");

  useEffect(() => {
    const sync = () => setUndecided(readCookieChoice() === null);
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    return () => window.removeEventListener(CONSENT_EVENT, sync);
  }, []);

  // Any open pop-up or the bag (they all mark themselves aria-modal).
  useEffect(() => {
    if (!undecided) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      setCovered(
        document.querySelector('[aria-modal="true"], dialog[open]') !== null,
      );
    };
    check();
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(check);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [undecided]);

  // Phones: the product page's pinned buttons sit just above this line.
  useEffect(() => {
    const root = document.documentElement;
    const bar = barRef.current;
    if (!show || !bar) {
      root.style.removeProperty("--cookie-bar-h");
      return;
    }
    const measure = () =>
      root.style.setProperty(
        "--cookie-bar-h",
        window.innerWidth < 768 ? `${bar.offsetHeight}px` : "0px",
      );
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(bar);
    return () => {
      resize.disconnect();
      root.style.removeProperty("--cookie-bar-h");
    };
  }, [show]);

  if (!show) return null;
  const choose = (choice: "granted" | "denied") => {
    saveCookieChoice(choice);
    track("cookie_choice", {
      choice: choice === "granted" ? "accepted" : "declined",
    });
  };
  return (
    <div
      ref={barRef}
      role="region"
      aria-label="Cookie choice"
      className="popup-backdrop-in fixed inset-x-0 bottom-0 z-[60] flex items-center gap-3 border-t border-onwei-blue bg-onwei-beige px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] font-grotesk text-onwei-blue desk:bottom-6 desk:left-6 desk:right-auto desk:max-w-[27rem] desk:flex-wrap desk:rounded-[1rem] desk:border desk:p-4 desk:shadow-[0_0.5rem_1.5rem_rgba(22,24,69,0.12)]"
    >
      <p className="min-w-0 flex-1 text-[length:max(0.75rem,11px)] leading-[1.35] desk:basis-full">
        {/* The word links to the privacy page: one short line on phones. */}
        <Link href="/privacy" className="underline underline-offset-2">
          Cookies
        </Link>{" "}
        help us improve your experience and ads.
      </p>
      <div className="flex shrink-0 gap-1.5 desk:ml-auto">
        <button
          type="button"
          onClick={() => choose("denied")}
          className="flex h-8 items-center justify-center rounded-full border border-onwei-blue px-2.5 text-[length:max(0.6875rem,10px)] uppercase tracking-[0.03em] desk:px-5"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => choose("granted")}
          className="flex h-8 items-center justify-center rounded-full bg-onwei-blue px-2.5 text-[length:max(0.6875rem,10px)] uppercase tracking-[0.03em] text-onwei-green desk:px-5"
        >
          Accept
        </button>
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
