"use client";

import { showsCategoryLink } from "../../lib/hiddenCategories";
import { useEffect, useRef, useState } from "react";
import Image from "@/_components/ScaledImage";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_LINKS } from "./navLinks";

// Quick links under the main menu (audit 2026-12-10: the phone menu needed
// more room and clearer rows).
const SHORTCUTS = [
  { label: "Search", href: "/search" },
  { label: "Account", href: "/account" },
  { label: "Contact", href: "/contact" },
] as const;

// Figma's mobile header (node 761:4767) has no menu affordance at all, no
// hamburger, no drawer state anywhere in the file, just logo + a decorative
// squiggle + account/cart icons. A real mobile visitor still needs a way to
// reach Shop/Pickleball/Pilates/etc., so per explicit approval this makes
// the logo itself the menu trigger, opening a panel that drops down from
// it, an intentional addition, not something copied from a Figma state.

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
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (
        !panelRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    panelRef.current?.querySelector<HTMLElement>("a")?.focus();

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  return (
    <div className="relative flex flex-col items-center">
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
        className="flex flex-col items-center gap-1"
      >
        <Image
          src={`/images/header${inverted ? "/inverted" : ""}/logo.svg`}
          alt="Onwei"
          width={72}
          height={34}
          priority
        />
        {/* Audit 2026-12-10: nothing said the logo opens the menu. */}
        <span
          aria-hidden
          className={`flex items-center gap-1 font-grotesk text-[length:max(0.625rem,10px)] uppercase tracking-[0.08em] ${inverted ? "text-onwei-green" : "text-onwei-blue"}`}
        >
          {open ? "Close" : "Menu"}
          <svg
            viewBox="0 0 10 6"
            className={`h-[0.375rem] w-[0.625rem] transition-transform ${open ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M1 1l4 4 4-4" />
          </svg>
        </span>
      </button>

      {open ? (
        <>
          {/* Dims the page behind the menu; a tap on it closes the menu. */}
          <div
            aria-hidden
            className="fixed inset-0 top-0 z-10 bg-[rgba(22,24,69,0.45)]"
          />
          <div
            ref={panelRef}
            role="menu"
            aria-label="Main menu"
            style={{ top: panelTop }}
            className={`fixed inset-x-4 z-20 mx-auto flex max-w-[26rem] flex-col gap-6 rounded-[1.5rem] px-6 pb-6 pt-4 shadow-[0_1.25rem_2.5rem_rgba(22,24,69,0.35)] ${inverted ? "bg-onwei-green" : "bg-onwei-blue"}`}
          >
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
                  className={`flex min-h-[2.75rem] items-center justify-center rounded-full border px-3 font-grotesk text-[length:max(0.75rem,11px)] uppercase tracking-[0.04em] ${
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
        </>
      ) : null}
    </div>
  );
}
