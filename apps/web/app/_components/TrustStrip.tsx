// Product page trust strip (client mat sheet, 2026-12-09): a heading and
// short points, set per category in admin (Categories). Hidden with no points.
export function TrustStrip({
  heading,
  points,
}: {
  heading: string | null;
  points: string[];
}) {
  if (points.length === 0) return null;
  return (
    <section className="flex flex-col items-center bg-onwei-blue px-6 py-10 text-onwei-beige desk:px-14 desk:py-12">
      <div className="flex w-full max-w-[90rem] flex-col items-center gap-5 text-center">
        {heading ? (
          <p className="font-display text-[2rem] font-bold uppercase leading-[0.9] desk:text-[2.5rem]">
            {heading}
          </p>
        ) : null}
        <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          {points.map((point) => (
            <li
              key={point}
              className="rounded-full border border-onwei-beige/40 px-4 py-2 font-grotesk text-[length:max(0.875rem,12px)]"
            >
              {point}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
