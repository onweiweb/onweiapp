import type { FeatureChip, FeatureChipIcon } from "@onwei/core/product-page";

// Client feedback 2026-12-09: up to three chips under the price, an icon
// with a bold line and an optional small line. Icons are simple line
// drawings so they take the text colour.
const PATHS: Record<FeatureChipIcon, React.ReactNode> = {
  layers: (
    <>
      <path d="M12 3 3 8l9 5 9-5-9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
  shield: <path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Z" />,
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
      <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6" />
    </>
  ),
  hand: (
    <path d="M8 13V6a1.5 1.5 0 0 1 3 0v5m0-6a1.5 1.5 0 0 1 3 0v6m0-5a1.5 1.5 0 0 1 3 0v8c0 4-3 6-6 6s-4-1-6-4l-2-3a1.5 1.5 0 0 1 2.5-1.5L8 13" />
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="0.5" />
    </>
  ),
  zap: <path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z" />,
  feather: (
    <>
      <path d="M20 4c-7 0-12 5-12 12v4" />
      <path d="M8 16h6c3-2 5-6 6-12M10 12h6" />
    </>
  ),
  spark: (
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />
  ),
  droplet: <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" />,
  flat: (
    <>
      <path d="M3 15h18" />
      <path d="M5 11h14" strokeDasharray="2 2" />
    </>
  ),
  cushion: (
    <>
      <rect x="3" y="8" width="18" height="8" rx="4" />
      <path d="M7 12h10" />
    </>
  ),
  grip: (
    <>
      <circle cx="7" cy="8" r="1.2" />
      <circle cx="12" cy="8" r="1.2" />
      <circle cx="17" cy="8" r="1.2" />
      <circle cx="7" cy="13" r="1.2" />
      <circle cx="12" cy="13" r="1.2" />
      <circle cx="17" cy="13" r="1.2" />
      <path d="M4 18h16" />
    </>
  ),
};

export function FeatureChips({ chips }: { chips: FeatureChip[] }) {
  if (chips.length === 0) return null;
  return (
    <ul className="grid w-full grid-cols-3 gap-2">
      {chips.map((chip) => (
        <li
          key={`${chip.icon}-${chip.title}`}
          className="flex flex-col items-center gap-1.5 rounded-[1rem] border border-onwei-blue/20 px-2 py-3 text-center text-onwei-blue"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            {PATHS[chip.icon]}
          </svg>
          <p className="font-display text-[length:max(0.75rem,11px)] font-semibold uppercase leading-tight">
            {chip.title}
          </p>
          {chip.text ? (
            <p className="font-grotesk text-[length:max(0.6875rem,10px)] leading-tight text-onwei-blue/70">
              {chip.text}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
