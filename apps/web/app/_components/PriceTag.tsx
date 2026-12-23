import { rupees as money } from "../../lib/messages/commerce";

// One way to show a price that has something off (owner, 2026-12-23: "at all
// places, use a similar approach"): today's price, the MRP struck through, and
// the % off, as on the product cards. The product page's big price block
// (VariantPrice) follows the same order at a larger size.

/** Whole percent `price` is below `mrp`, or 0. */
export function percentOff(price: number, mrp?: number | null): number {
  return mrp && mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
}

/** "~~₹4,275~~ 15% off", or nothing when nothing is off. */
export function MrpOff({
  price,
  mrp,
  className = "",
}: {
  price: number;
  mrp?: number | null;
  className?: string;
}) {
  const off = percentOff(price, mrp);
  if (!off || !mrp) return null;
  return (
    <span className={`normal-case ${className}`}>
      <span className="font-normal text-onwei-blue/60 line-through">
        {money(mrp)}
      </span>{" "}
      <span className="font-semibold">{off}% off</span>
    </span>
  );
}

/** "₹3,633 ~~₹4,275~~ 15% off"; just the price when nothing is off. */
export function PriceTag({
  price,
  mrp,
  className = "",
}: {
  price: number;
  mrp?: number | null;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex flex-wrap items-baseline gap-x-1.5 ${className}`}
    >
      <span>{money(price)}</span>
      <MrpOff price={price} mrp={mrp} className="text-[0.85em]" />
    </span>
  );
}
