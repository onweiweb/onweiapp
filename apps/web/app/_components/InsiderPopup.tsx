"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import Image from "@/_components/ScaledImage";
import { InsiderAccessForm } from "./InsiderAccessForm";
import { SheetHandle } from "./SheetHandle";
import { WaitlistForm } from "./WaitlistForm";

// Joining Insiders over the page (client feedback 2026-12-22: "can this come
// as a pop up instead of taking them to a separate page?"). Any link to
// /insiders (header, footer, the product page's "Be an Insider", the
// Insider-week pop-up) opens this instead; /insiders stays as a page for
// shared links and for opening in a new tab. The form is the one /insiders
// shows: the Insider number and the apply form together when joining is
// invite-only, the open signup otherwise. No Figma frame: the Insider-week
// pop-up's sheet and card (owner-approved 2026-12-09) around the page's form.

const OPEN_EVENT = "onwei:insider-popup-open";

/** Opens the Insiders pop-up from code (a button rather than a link). */
export function openInsiderPopup() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

interface Mode {
  inviteOnly: boolean;
  instagramUrl: string | null;
}

/** A plain left click on a link to /insiders, made on another page. */
function insidersLinkClick(event: MouseEvent): HTMLAnchorElement | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return null;
  }
  const link = (event.target as Element | null)?.closest?.("a");
  if (!link || !link.href) return null;
  if (link.target && link.target !== "_self") return null;
  if (link.hasAttribute("data-insiders-page")) return null;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  if (url.pathname !== "/insiders") return null;
  if (window.location.pathname === "/insiders") return null;
  return link;
}

export function InsiderPopup() {
  // The page it was opened on: moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [failed, setFailed] = useState(false);
  const pathname = usePathname();
  const open = openOn !== null && openOn === pathname;

  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);

  // Window capture runs before next/link and the page loader: the click
  // stays on this page. The link's own onClick (analytics, closing another
  // pop-up) still runs; next/link then sees defaultPrevented and stays put.
  useEffect(() => {
    const show = () => {
      setFailed(false);
      setOpenOn(window.location.pathname);
    };
    const onClick = (event: MouseEvent) => {
      if (!insidersLinkClick(event)) return;
      event.preventDefault();
      show();
    };
    const onOpen = () => show();
    window.addEventListener("click", onClick, true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open || mode) return;
    let live = true;
    fetch("/api/insider/mode")
      .then((r) => r.json() as Promise<{ ok: boolean } & Mode>)
      .then((data) => {
        if (!live) return;
        if (data.ok) setMode(data);
        else setFailed(true);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    ref.current?.focus();
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenOn(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!open) return null;
  const close = () => setOpenOn(null);

  return (
    <div
      className="popup-backdrop-in fixed inset-0 z-[75] flex items-end justify-center bg-[rgba(22,24,69,0.62)] desk:items-center desk:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="popup-panel-in relative flex max-h-[92dvh] w-full flex-col rounded-t-[1.875rem] bg-onwei-beige text-onwei-blue outline-none desk:max-h-[90dvh] desk:w-[36rem] desk:rounded-[1.875rem]"
      >
        <SheetHandle panelRef={ref} onClose={close} className="pt-2" />
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="absolute right-4 top-4 z-10 size-9 max-desk:hidden desk:right-6 desk:top-6 desk:size-11"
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
        <div className="flex flex-col gap-5 overflow-y-auto overscroll-contain px-5 pb-8 pt-2 desk:px-10 desk:pb-10 desk:pt-10">
          <div className="flex flex-col gap-2 desk:pr-12">
            <h2
              id={titleId}
              className="font-display text-[length:max(2.25rem,26px)] font-bold uppercase leading-[0.9] desk:text-[length:max(2.75rem,28px)]"
            >
              Become an Insider
            </h2>
            {mode ? (
              <p className="font-grotesk text-[length:max(0.875rem,11px)] leading-[1.3]">
                {mode.inviteOnly
                  ? "Have an Insider's number? Enter it and you're in. No number? Fill in the form and we'll get back to you."
                  : "Takes under a minute. Your personal Insider code comes by email."}
              </p>
            ) : null}
          </div>
          {mode ? (
            mode.inviteOnly ? (
              <InsiderAccessForm />
            ) : (
              <WaitlistForm instagramUrl={mode.instagramUrl} place="insiders" />
            )
          ) : failed ? (
            <p className="font-grotesk text-[length:max(0.875rem,12px)]">
              This didn&apos;t load.{" "}
              <a
                href="/insiders"
                data-insiders-page=""
                className="underline underline-offset-2"
              >
                Open the Insiders page
              </a>
            </p>
          ) : (
            <p
              role="status"
              className="font-grotesk text-[length:max(0.875rem,12px)] opacity-70"
            >
              Loading...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
