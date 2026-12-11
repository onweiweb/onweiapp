"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { SquiggleLoader } from "./SquiggleLoader";
import { track } from "../../lib/analytics/track";
import { SLOW_MS, connectionType } from "../../lib/analytics/speed";

// Shows the squiggle loader over a lightly faded page from the moment a
// shopper taps a link (or submits a search) until the next page is on
// screen (owner, 2026-12-10: page changes felt frozen, then abrupt). Waits
// 120ms before showing, so fast, prefetched pages never flash it.
const SHOW_AFTER_MS = 120;
// A tapped page that hasn't arrived by now is loaded the plain way (a full
// page load), which always works: on some phones and mobile networks the
// in-app page change stalled for 30 to 50 seconds while a refresh was
// instant (owner, 2026-12-11).
const GIVE_UP_MS = 6000;

// Runs in the capture phase, before next/link's own handler (which always
// cancels the browser's navigation to do its own), so defaultPrevented can't
// be used. A link that sometimes stays put marks itself data-no-loader.
function isInternalNavigation(event: MouseEvent): boolean {
  if (event.button !== 0) return false;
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
      if (ms > SLOW_MS)
        track("slow_navigation", {
          from_path: tap.from,
          to_path: tap.to,
          ms,
          gave_up: false,
          connection: connectionType(),
        });
    }
    return clear;
  }, [url]);

  useEffect(() => {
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
        track("slow_navigation", {
          from_path: tap.from,
          to_path: tap.to,
          ms: GIVE_UP_MS,
          gave_up: true,
          connection: connectionType(),
        });
        if (tap.href) {
          // Keep the loader up and give the report a moment to go out.
          setVisible(true);
          setTimeout(() => {
            // Unless the page change finished in the meantime.
            if (window.location.pathname === tap.from)
              window.location.assign(tap.href);
          }, 300);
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
    <div
      aria-hidden={!visible}
      className={`pointer-events-none fixed inset-0 z-[80] flex items-center justify-center bg-onwei-beige/50 transition-opacity duration-200 ${visible ? "opacity-100" : "opacity-0"}`}
    >
      {visible ? <SquiggleLoader size="lg" label="Loading the page" /> : null}
    </div>
  );
}
