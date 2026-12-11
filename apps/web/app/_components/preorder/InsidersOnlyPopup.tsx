"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import Image from "@/_components/ScaledImage";
import { SheetHandle } from "../SheetHandle";

// Insider week: pre-orders are for Onwei Insiders only. Shown when someone who isn't a
// signed-in Insider tries to put a pre-order in the bag. Built from the
// pre-order pop-up (Figma 1257:6055 / 1257:6666): same green card, close
// button and buttons (owner approved reusing it, 2026-12-09).
export function InsidersOnlyPopup({
  signedIn,
  onClose,
}: {
  signedIn: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const button =
    "flex w-full items-center justify-center rounded-full px-6 py-4 font-display text-[length:max(0.9375rem,13px)] font-medium uppercase tracking-[0.06em]";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[rgba(22,24,69,0.62)] desk:items-center desk:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative flex w-full flex-col items-start gap-4 rounded-t-[1.875rem] bg-onwei-green px-5 pb-6 pt-[1.875rem] text-onwei-blue outline-none drop-shadow-[0_-0.625rem_1.25rem_rgba(22,24,69,0.35)] desk:w-[32rem] desk:gap-5 desk:rounded-[1.875rem] desk:px-10 desk:pb-9 desk:pt-11 desk:drop-shadow-[0_1.875rem_2.5rem_rgba(22,24,69,0.35)]"
      >
        <SheetHandle panelRef={ref} onClose={onClose} className="-mt-6 -mb-2" />
        <span className="rounded-full bg-onwei-blue px-3 py-[0.375rem] font-grotesk text-[length:max(0.6875rem,10px)] font-medium uppercase tracking-[0.06em] text-onwei-white">
          Insiders only
        </span>
        <h2
          id={titleId}
          className="font-display text-[length:max(2.25rem,26px)] font-bold uppercase leading-[0.9] desk:text-[length:max(2.75rem,28px)]"
        >
          Pre-orders are
          <br />
          for Insiders
        </h2>
        <p className="font-grotesk text-[length:max(0.875rem,12px)] leading-[1.5]">
          It&apos;s Insider week: pre-orders are open to Onwei Insiders only.
          Apply to become an Insider, and once we approve you, you can pre-order
          at your Insider price. Everyone else can pre-order when the next lap
          opens.
        </p>
        <div className="flex w-full flex-col gap-3 pt-1">
          <Link
            href="/insiders"
            onClick={onClose}
            className={`${button} bg-onwei-blue text-onwei-white`}
          >
            Become an Insider
          </Link>
          {signedIn ? null : (
            <Link
              href={`/login?next=${encodeURIComponent(pathname)}`}
              onClick={onClose}
              className={`${button} border border-onwei-blue text-onwei-blue`}
            >
              Already an Insider? Sign in
            </Link>
          )}
        </div>
        {signedIn ? (
          <p className="font-grotesk text-[length:max(0.75rem,11px)] leading-[1.5]">
            Already an Insider? Sign in with the email or phone number you
            joined with.
          </p>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 size-9 desk:right-6 desk:top-6 desk:size-11"
        >
          <Image
            src="/images/preorder/close.svg"
            alt=""
            width={44}
            height={44}
            aria-hidden
            className="size-full"
          />
        </button>
      </div>
    </div>
  );
}
