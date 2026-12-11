"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";

// Header search (client feedback 2026-12-09, products only). The magnifier
// opens a small search box right under it (owner, 2026-12-10) instead of
// sending people to a separate page first; submitting goes to /search for
// the results. Drawn inline so it takes the header colour.
export function SearchLink({
  className = "",
  boxClassName = "",
}: {
  /** The icon's size and colour. */
  className?: string;
  /** The 44px tap box around it (owner, 2026-12-11: icons were misclicked). */
  boxClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [panelTop, setPanelTop] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pathname = usePathname();
  // The last search, read when the box opens (useSearchParams would need a
  // Suspense boundary around every header).
  const [current, setCurrent] = useState("");

  // Close whenever the page changes (a search was submitted).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={open ? "Close search" : "Search products"}
        aria-expanded={open}
        onClick={() => {
          const rect = triggerRef.current?.getBoundingClientRect();
          if (rect) setPanelTop(rect.bottom + 16);
          setCurrent(
            pathname === "/search"
              ? (new URLSearchParams(window.location.search).get("q") ?? "")
              : "",
          );
          setOpen((value) => !value);
        }}
        className={`ui-icon-box relative z-30 ${boxClassName}`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          className={className}
          aria-hidden
        >
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" />
          ) : (
            <>
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m15.5 15.5 5 5" />
            </>
          )}
        </svg>
      </button>

      {/* In a portal on <body>: inside the header it sat under the sticky
          pre-order banner (same z-index, later in the page). */}
      {open
        ? createPortal(
            <>
              {/* A tap outside closes it (on click, so the tap doesn't fall
              through to the page underneath). */}
              <div
                aria-hidden
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-[60] bg-[rgba(22,24,69,0.35)]"
              />
              <form
                action="/search"
                method="get"
                role="search"
                style={{ top: panelTop }}
                className="fixed inset-x-4 z-[61] ml-auto flex max-w-[26rem] gap-2 rounded-full bg-onwei-blue p-1.5 shadow-[0_1rem_2rem_rgba(22,24,69,0.3)] desk:right-14 desk:left-auto desk:w-[26rem]"
              >
                <label htmlFor="header-search-q" className="sr-only">
                  Search products
                </label>
                <input
                  ref={inputRef}
                  id="header-search-q"
                  name="q"
                  type="search"
                  defaultValue={current}
                  placeholder="Search, e.g. mat or paddle"
                  maxLength={80}
                  required
                  className="min-w-0 flex-1 rounded-full bg-onwei-beige px-4 py-2 font-grotesk text-[length:max(1rem,16px)] text-onwei-blue outline-none placeholder:text-onwei-blue/50 [&::-webkit-search-cancel-button]:hidden"
                />
                <button
                  type="submit"
                  className="rounded-full px-4 font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.04em] text-onwei-beige"
                >
                  Go
                </button>
              </form>
            </>,
            document.body,
          )
        : null}
    </>
  );
}
