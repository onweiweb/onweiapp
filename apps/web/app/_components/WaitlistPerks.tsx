// "Insider perks" strip under the waitlist header (owner mockup,
// 2026-12-07, not in Figma). It replaces the "Unlock an All Access..." line
// on phones so the signup form fits on the first screen. On computers it is
// one centred row (owner, 2026-12-07). The lime shade is
// taken from the owner's mockup.

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function GiftIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-full">
      <rect x="4" y="9" width="16" height="11" rx="1" {...stroke} />
      <path d="M3 9h18M12 9v11" {...stroke} />
      <path
        d="M12 9c-1.5-3-5-3.5-5-1.5S10 9 12 9Zm0 0c1.5-3 5-3.5 5-1.5S14 9 12 9Z"
        {...stroke}
      />
    </svg>
  );
}

function EarlyIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-full">
      <circle cx="12" cy="13" r="7" {...stroke} />
      <path d="M12 9v4l2.5 2M10 3h4M12 3v3" {...stroke} />
    </svg>
  );
}

function EventsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-full">
      <circle cx="9" cy="9" r="3" {...stroke} />
      <circle cx="16.5" cy="10" r="2.5" {...stroke} />
      <path
        d="M3.5 19c.5-3.2 2.8-5 5.5-5s5 1.8 5.5 5M14.5 14.6c.6-.4 1.3-.6 2-.6 2.2 0 3.8 1.5 4 4.5"
        {...stroke}
      />
    </svg>
  );
}

function SurpriseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-full">
      <path
        d="M11 4c.6 3.8 2.2 5.4 6 6-3.8.6-5.4 2.2-6 6-.6-3.8-2.2-5.4-6-6 3.8-.6 5.4-2.2 6-6Z"
        {...stroke}
      />
      <path
        d="M18 15c.3 1.6 1 2.3 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5Z"
        {...stroke}
      />
    </svg>
  );
}

const PERKS = [
  { label: ["Gifts &", "discounts"], Icon: GiftIcon },
  { label: ["Early", "access"], Icon: EarlyIcon },
  { label: ["Insider", "events"], Icon: EventsIcon },
  { label: ["Fun", "surprises"], Icon: SurpriseIcon },
];

export function WaitlistPerks() {
  return (
    <div className="flex w-full items-center gap-2 bg-[#d1e292] px-4 py-2 text-onwei-blue desk:justify-center desk:gap-14 desk:px-14 desk:py-3">
      <div className="flex shrink-0 items-center gap-1">
        <p className="font-script text-[1.0625rem] uppercase leading-[1] -rotate-6 desk:rotate-0 desk:text-script-md">
          Insider
          <br className="desk:hidden" /> perks
        </p>
        <svg
          viewBox="0 0 24 16"
          aria-hidden
          className="h-[0.875rem] w-[1.25rem] shrink-0 desk:h-[1.125rem] desk:w-[1.625rem] desk:-rotate-12"
        >
          <path
            d="M2 3c3 8 10 10 18 8M16 7l4 4-5 2"
            {...stroke}
            strokeWidth={1.8}
          />
        </svg>
      </div>
      <ul className="flex flex-1 items-start justify-between desk:flex-none desk:items-center desk:gap-12">
        {PERKS.map(({ label, Icon }) => (
          <li
            key={label.join(" ")}
            className="flex w-[3.75rem] flex-col items-center gap-1 text-center desk:w-auto desk:flex-row desk:gap-3 desk:text-left"
          >
            <span className="flex size-[2.25rem] items-center justify-center rounded-full border border-onwei-blue bg-onwei-beige p-[0.4375rem]">
              <Icon />
            </span>
            <span className="font-grotesk text-[length:max(0.625rem,9px)] font-bold leading-[1.1] desk:text-[length:max(0.9375rem,11px)]">
              {label[0]}
              <br className="desk:hidden" /> {label[1]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
