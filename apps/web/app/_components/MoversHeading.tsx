/**
 * Reviews heading. "Chosen by N+ everyday movers" once staff set the number
 * in admin Settings, "Chosen by everyday movers" until then (client feedback
 * 2026-11-16: start without a number, add it as it grows).
 */
export function MoversHeading({
  count,
  before = "Chosen by",
  after = "everyday movers",
}: {
  count: number | null;
  /** Words before and after the number (homepage: admin Site text). */
  before?: string;
  after?: string;
}) {
  return (
    <>
      {`${before} `}
      {count && count > 0 ? `${count.toLocaleString("en-IN")}+ ` : ""}
      <br />
      {after}
    </>
  );
}
