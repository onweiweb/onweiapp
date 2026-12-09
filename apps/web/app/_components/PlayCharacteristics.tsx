import Image from "@/_components/ScaledImage";
import type { RatingBar } from "@onwei/core/product-page";

// Decorative (non-interactive), Figma's Slider component (node 759:3088 /
// 438:3117) is a flat, uncolored track with just a dot marker positioned at
// the value, no filled/progress segment. Renders real per-product data
// (score bars entered in admin), not a fake/invented
// reading.
function Bar({ label, value }: { label: string; value: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="flex flex-col gap-1.5">
      <p className="font-display text-[length:max(0.875rem,11px)] font-medium uppercase leading-none text-onwei-blue">
        {label}
      </p>
      {/* Figma 438:3094: 4px track at 30% navy, 6px yellow fill up to the
          value, 20px thumb on its end. */}
      <div className="relative h-5 w-full">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-[0.1875rem] bg-onwei-blue/30" />
        <div
          className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-[0.1875rem] bg-onwei-green"
          style={{ width: `${clamped}%` }}
        />
        <Image
          src="/images/pdp/slider-thumb.svg"
          alt=""
          width={20}
          height={20}
          aria-hidden
          className="absolute top-1/2 -translate-y-1/2"
          style={{ left: `calc(${clamped}% - 20px)` }}
        />
      </div>
    </div>
  );
}

/** Score bars (paddles: Power, Spin, Control; mats: Grip, Cushion...). */
export function PlayCharacteristics({
  ratings,
  note,
}: {
  ratings: RatingBar[];
  note?: string | null;
}) {
  if (ratings.length === 0) return null;
  return (
    <div className="flex w-full flex-col gap-3 py-3">
      {ratings.map((rating) => (
        <Bar key={rating.label} label={rating.label} value={rating.value} />
      ))}
      {note ? (
        <p className="font-grotesk text-[length:max(0.75rem,11px)] italic text-onwei-blue/70">
          {note}
        </p>
      ) : null}
    </div>
  );
}
