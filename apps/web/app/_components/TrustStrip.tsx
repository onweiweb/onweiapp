import Image from "@/_components/ScaledImage";

// Product page trust strip (client mat sheet, 2026-12-09): a heading and
// short points, set per category in admin (Categories). Hidden with no points.
//
// Owner, 2026-12-10: built like the review strip (ReviewMarquee): the
// heading sits above a full-width navy band that scrolls the points as
// blocks with the divider mark between them. Same loop, two identical groups
// moved by exactly -50% so the restart is invisible.
const REPEATS = 3;

function PointGroup({ points }: { points: readonly string[] }) {
  const repeated = Array.from({ length: REPEATS }, () => points).flat();
  return (
    <div className="flex shrink-0 items-center">
      {repeated.map((point, index) => (
        <div key={index} className="flex shrink-0 items-center">
          {/* One line each, however long (owner, 2026-12-10: a fixed width
              wrapped long points onto three lines). */}
          <p className="whitespace-nowrap font-grotesk text-[length:max(0.875rem,11px)] uppercase leading-[1.25] text-onwei-white">
            {point}
          </p>
          <Image
            src="/images/hero/marquee-divider.svg"
            alt=""
            width={20}
            height={15}
            className="mx-10 desk:mx-14"
          />
        </div>
      ))}
    </div>
  );
}

export function TrustStrip({
  heading,
  points,
}: {
  heading: string | null;
  points: string[];
}) {
  if (points.length === 0) return null;
  return (
    <section className="flex w-full flex-col items-center gap-6 pt-10 desk:gap-8 desk:pt-14">
      {heading ? (
        <h2 className="px-6 text-center font-display text-[2rem] font-bold uppercase leading-[0.9] text-onwei-blue desk:text-[2.5rem]">
          {heading}
        </h2>
      ) : null}
      {/* Readers get the points once, as a list; the moving band is decoration. */}
      <ul className="sr-only">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <div
        className="w-full overflow-hidden bg-onwei-blue py-[1.4375rem]"
        aria-hidden
      >
        <div className="flex w-max animate-[onwei-marquee_60s_linear_infinite]">
          <PointGroup points={points} />
          <PointGroup points={points} />
        </div>
      </div>
    </section>
  );
}
