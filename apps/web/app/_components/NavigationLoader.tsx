"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { isDragReleaseClick } from "./DragScroll";
import { track } from "../../lib/analytics/track";
import {
  SLOW_MS,
  connectionType,
  navigationTiming,
  watchLongTasks,
} from "../../lib/analytics/speed";

// Shows a thin progress bar along the top from the moment a shopper taps a
// link (or submits a search) until the next page is on screen (owner,
// 2026-12-10: page changes felt frozen, then abrupt). The squiggle that sat
// over the page was removed (owner, 2026-12-17): over a product photo a
// short wait looked like a stuck page. Waits
// 120ms before showing, so fast, prefetched pages never flash it. The page
// itself is never faded (2026-12-15: a faded page on slow phones read as
// "the site is broken").
const SHOW_AFTER_MS = 120;
// A tapped page that hasn't arrived by now is loaded the plain way (a full
// page load), which always works: on some phones and mobile networks the
// in-app page change stalled for 30 to 50 seconds while a refresh was
// instant (owner, 2026-12-11). Our loader goes away then and the browser's
// own loading bar takes over: keeping it up made a slow reload look stuck.
const GIVE_UP_MS = 6000;

// Runs in the capture phase, before next/link's own handler (which always
// cancels the browser's navigation to do its own), so defaultPrevented can't
// be used. A link that sometimes stays put marks itself data-no-loader.
function isInternalNavigation(event: MouseEvent): boolean {
  if (event.button !== 0) return false;
  // Something earlier in the capture phase kept the page (the Insiders
  // pop-up opening in place of /insiders): next/link hasn't run yet, so this
  // is never its own preventDefault.
  if (event.defaultPrevented) return false;
  // The end of a mouse drag along a row: DragScroll cancels this click.
  if (isDragReleaseClick()) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return false;
  }
  const link = (event.target as Element | null)?.closest?.("a");
  if (!link || !link.href) return false;
  if (link.target && link.target !== "_self") return false;
  if (link.hasAttribute("download")) return false;
  if (link.closest("[data-no-loader]")) return false;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  // Same page (or just a #section on it): nothing to wait for.
  const here = window.location;
  if (url.pathname === here.pathname && url.search === here.search) {
    return false;
  }
  // API and file links are downloads, not pages.
  if (url.pathname.startsWith("/api/")) return false;
  return true;
}

export function NavigationLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const giveUpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // When the tap happened and where it was going, for the speed report.
  const pending = useRef<{
    at: number;
    from: string;
    to: string;
    /** The full link, for the fallback page load. Empty for searches. */
    href: string;
  } | null>(null);

  function clear() {
    if (showTimer.current) clearTimeout(showTimer.current);
    if (giveUpTimer.current) clearTimeout(giveUpTimer.current);
    showTimer.current = null;
    giveUpTimer.current = null;
  }

  // The new page is here: hide.
  const url = `${pathname}?${searchParams.toString()}`;
  const [lastUrl, setLastUrl] = useState(url);
  if (url !== lastUrl) {
    setLastUrl(url);
    setVisible(false);
  }
  useEffect(() => {
    const tap = pending.current;
    pending.current = null;
    if (tap) {
      const ms = Math.round(performance.now() - tap.at);
      if (ms > SLOW_MS) {
        const timing = navigationTiming(tap.at, tap.to);
        track("slow_navigation", {
          from_path: tap.from,
          to_path: tap.to,
          ms,
          gave_up: false,
          connection: connectionType(),
          data_ms: timing.dataMs,
          prefetched: timing.prefetched,
          busy_ms: timing.busyMs,
        });
      }
    }
    return clear;
  }, [url]);

  useEffect(() => {
    watchLongTasks();
    function start(to: string, href = "") {
      clear();
      pending.current = {
        at: performance.now(),
        from: window.location.pathname,
        to,
        href,
      };
      showTimer.current = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
      giveUpTimer.current = setTimeout(() => {
        clear();
        setVisible(false);
        const tap = pending.current;
        pending.current = null;
        if (!tap) return;
        // Sent at once as a beacon: a full page load may follow right away.
        track(
          "slow_navigation",
          {
            from_path: tap.from,
            to_path: tap.to,
            ms: GIVE_UP_MS,
            gave_up: true,
            connection: connectionType(),
            ...(() => {
              const timing = navigationTiming(tap.at, tap.to);
              return {
                data_ms: timing.dataMs,
                prefetched: timing.prefetched,
                busy_ms: timing.busyMs,
              };
            })(),
          },
          { beforeUnload: true },
        );
        // Unless the page change finished in the meantime.
        if (tap.href && window.location.pathname === tap.from) {
          window.location.assign(tap.href);
        }
      }, GIVE_UP_MS);
    }
    function onClick(event: MouseEvent) {
      if (!isInternalNavigation(event)) return;
      const link = (event.target as Element).closest("a");
      if (!link) return;
      start(new URL(link.href).pathname, link.href);
    }
    function onSubmit(event: SubmitEvent) {
      const form = event.target as HTMLFormElement | null;
      // Only plain GET forms that leave the page (the search box); forms
      // handled in the page show their own progress.
      if (event.defaultPrevented || !form) return;
      if ((form.method || "get").toLowerCase() !== "get") return;
      start(new URL(form.action || window.location.href).pathname);
    }
    // A page restored from the back/forward cache must not keep it up.
    function onPageShow() {
      clear();
      pending.current = null;
      setVisible(false);
    }
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onPageShow);
      clear();
    };
  }, []);

  return (
    <div aria-hidden={!visible} className="pointer-events-none">
      <div
        className={`fixed inset-x-0 top-0 z-[80] h-[max(0.1875rem,2px)] overflow-hidden transition-opacity duration-200 ${visible ? "opacity-100" : "opacity-0"}`}
      >
        {visible ? (
          <div className="nav-progress h-full w-full bg-onwei-blue" />
        ) : null}
      </div>
      {/* For screen readers; nothing on screen but the bar. */}
      <p role="status" className="sr-only">
        {visible ? "Loading the page" : ""}
      </p>
    </div>
  );
}
