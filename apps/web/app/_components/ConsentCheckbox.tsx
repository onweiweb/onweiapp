"use client";

import { useId } from "react";

// Consent on public forms (owner, 2026-12-16): forms show a "By signing in,
// you agree to..." line (ConsentNotice) and pressing the button is the
// agreement, so nobody is stopped by a box they missed. The tick box is kept
// only for optional extras, like WhatsApp offers at checkout, which must stay
// unticked until the shopper ticks them. Legal links open in a new tab so the
// visitor does not lose what they typed.

type Policy = "privacy" | "terms";

const LINK_CLASS = "underline underline-offset-2";

function PolicyLinks({ links }: { links: Policy[] }) {
  return (
    <>
      {links.includes("privacy") && (
        <a
          href="/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_CLASS}
        >
          Privacy Policy
        </a>
      )}
      {links.length === 2 && " and "}
      {links.includes("terms") && (
        <a
          href="/terms"
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_CLASS}
        >
          Terms
        </a>
      )}
      .
    </>
  );
}

/** "By signing in, you agree to the Privacy Policy and Terms." No box. */
export function ConsentNotice({
  lead,
  links,
  tone = "blue",
}: {
  /** Text before the links, e.g. "By signing in, you agree to the". */
  lead: string;
  links: Policy[];
  tone?: "blue" | "beige";
}) {
  const color = tone === "beige" ? "text-onwei-beige" : "text-onwei-blue";
  return (
    <p
      className={`font-grotesk text-[length:max(0.8125rem,11px)] leading-[1.4] ${color}`}
    >
      {lead} <PolicyLinks links={links} />
    </p>
  );
}

/** An optional tick box (marketing extras). Never blocks the form. */
export function ConsentCheckbox({
  checked,
  onChange,
  tone = "blue",
  links = [],
  lead = "",
  required = false,
  small = false,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  tone?: "blue" | "beige";
  /** Which policies the text links to. */
  links?: Policy[];
  /** Text before the links, e.g. "I agree to the". */
  lead?: string;
  /** Optional boxes (marketing) must never block the form. */
  required?: boolean;
  /** Smaller box and text, for a one-line note (checkout offers). */
  small?: boolean;
  /** Own wording instead of lead and links. */
  children?: React.ReactNode;
}) {
  const id = useId();
  const color = tone === "beige" ? "text-onwei-beige" : "text-onwei-blue";
  const box =
    tone === "beige"
      ? "border-onwei-beige checked:bg-onwei-beige focus-visible:outline-onwei-beige"
      : "border-onwei-blue checked:bg-onwei-blue focus-visible:outline-onwei-blue";
  const tick = tone === "beige" ? "text-onwei-purple" : "text-onwei-green";

  return (
    <div
      className={`flex items-start font-grotesk leading-[1.4] ${small ? "gap-2 text-[length:max(0.75rem,11px)]" : "gap-3 text-[length:max(0.8125rem,11px)]"} ${color}`}
    >
      {/* Custom box: the native one cannot be restyled to match the pill
          inputs. The input stays a real checkbox (keyboard, screen readers,
          native required validation), the tick is a sibling svg shown by
          the peer-checked state. */}
      <span
        className={`relative mt-[0.0625rem] shrink-0 ${small ? "size-[1rem]" : "size-[1.25rem]"}`}
      >
        <input
          id={id}
          type="checkbox"
          required={required}
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className={`peer size-full cursor-pointer appearance-none rounded-[0.375rem] border-[1.5px] bg-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${box}`}
        />
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className={`pointer-events-none absolute inset-0 m-auto size-[0.75rem] scale-50 opacity-0 transition-all peer-checked:scale-100 peer-checked:opacity-100 ${tick}`}
        >
          <path
            d="M3 8.5l3.2 3.2L13 4.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <label htmlFor={id} className="cursor-pointer">
        {children ?? (
          <>
            {lead} <PolicyLinks links={links} />
          </>
        )}
      </label>
    </div>
  );
}
