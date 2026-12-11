"use client";

import { showsCategoryLink } from "../../lib/hiddenCategories";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_LINKS } from "./navLinks";
import { SheetHandle } from "./SheetHandle";

// Quick links under the main menu (audit 2026-12-10: the phone menu needed
// more room and clearer rows).
const SHORTCUTS = [
  { label: "Search", href: "/search" },
  { label: "Account", href: "/account" },
  { label: "Contact", href: "/contact" },
] as const;

// Figma's mobile header (node 761:4767) has no menu affordance at all. The
// owner asked (2026-12-10) for a hamburger next to the squiggle on the left;
// it opens a full-width panel under the header. The logo is just the logo
// (links home).

export function MobileNav({
  inverted = false,
  hiddenSlugs = [],
}: {
  inverted?: boolean;
  /** Categories hidden in pre-order mode (see lib/hiddenCategories). */
  hiddenSlugs?: readonly string[];
}) {
  const links = NAV_LINKS.filter((link) =>
    showsCategoryLink(link.href, hiddenSlugs),
  );
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // The panel spans the screen (16px each side) just under the menu button.
  const [panelTop, setPanelTop] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  // Escape-to-close, click-outside-to-close, and moving focus into the
  // panel on open, none of this existed before, so a keyboard user had no
  // way to close the menu short of tabbing all the way through it, and a
  // screen reader had no indication this was a menu at all (no role, no
  // focus management).
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("keydown", handleKeyDown);
    panelRef.current?.querySelector<HTMLElement>("a")?.focus();

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="relative flex items-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          const rect = triggerRef.current?.getBoundingClientRect();
          if (rect) setPanelTop(rect.bottom + 12);
          setOpen((value) => !value);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={open ? "Close menu" : "Open menu"}
        className={`ui-icon relative z-30 -ml-2 flex size-11 items-center justify-center ${inverted ? "text-onwei-green" : "text-onwei-blue"}`}
      >
        {/* Hamburger, an X while open (owner, 2026-12-10). */}
        <svg
          viewBox="0 0 24 24"
          aria-hidden
          className="size-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" />
          )}
        </svg>
      </button>

      {/* In a portal on <body>: inside the header the sticky pre-order banner
          (same z-index, later in the page) covered the top of the menu. */}
      {open
        ? createPortal(
            <>
              {/* Dims the page behind the menu; a tap on it closes the menu.
              Closing on click, not pointerdown: closing on pointerdown removed
              the overlay mid-tap, so the tap's click landed on whatever was
              under it (the menu button reopened the menu, a blink). The
              button sits above the overlay (z-30) so it toggles directly. */}
              <div
                aria-hidden
                onClick={() => setOpen(false)}
                className="fixed inset-0 top-0 z-[60] bg-[rgba(22,24,69,0.45)]"
              />
              <div
                ref={panelRef}
                role="menu"
                aria-label="Main menu"
                style={{ top: panelTop }}
                className={`fixed inset-x-4 z-[61] mx-auto flex max-w-[26rem] flex-col gap-6 rounded-[1.5rem] px-6 pb-6 pt-4 shadow-[0_1.25rem_2.5rem_rgba(22,24,69,0.35)] ${inverted ? "bg-onwei-green" : "bg-onwei-blue"}`}
              >
                <SheetHandle
                  panelRef={panelRef}
                  onClose={() => setOpen(false)}
                  label="Close menu"
                  className={`-mt-2 -mb-4 ${inverted ? "text-onwei-blue" : "text-onwei-beige"}`}
                />
                <ul className="flex flex-col">
                  {links.map((link) => {
                    const current =
                      pathname === link.href ||
                      pathname.startsWith(`${link.href}/`);
                    return (
                      <li
                        key={link.label}
                        role="none"
                        className={`border-b last:border-b-0 ${inverted ? "border-onwei-blue/15" : "border-onwei-beige/15"}`}
                      >
                        <Link
                          role="menuitem"
                          href={link.href}
                          onClick={close}
                          aria-current={current ? "page" : undefined}
                          className={`flex min-h-[3.5rem] items-center justify-between gap-4 py-3 font-display text-[length:max(1.375rem,20px)] font-bold uppercase leading-none ${
                            current
                              ? inverted
                                ? "text-onwei-blue underline decoration-2 underline-offset-[0.375rem]"
                                : "text-onwei-green"
                              : inverted
                                ? "text-onwei-blue"
                                : "text-onwei-beige"
                          }`}
                        >
                          {link.label}
                          <svg
                            viewBox="0 0 16 16"
                            aria-hidden
                            className="size-4 shrink-0 opacity-70"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M3 8h10M9 4l4 4-4 4" />
                          </svg>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <div className="grid grid-cols-3 gap-2">
                  {SHORTCUTS.map((item) => (
                    <Link
                      key={item.href}
                      role="menuitem"
                      href={item.href}
                      onClick={close}
                      className={`ui-btn flex min-h-[2.75rem] items-center justify-center rounded-full border px-3 font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.04em] ${
                        inverted
                          ? "border-onwei-blue text-onwei-blue"
                          : "border-onwei-beige/40 text-onwei-beige"
                      }`}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
