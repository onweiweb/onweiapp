import type { CartPreorder } from "@onwei/core";

// Under the bag and checkout totals while a pre-order lap runs: the gifts and
// the lap discount locked in. Paid in full today. No Figma frame; styled like
// the totals above it (design approved 2026-11-26).
export function PreorderSummary({ preorder }: { preorder: CartPreorder }) {
  // 0% means the lap isn't theirs (Insider week, not signed in as an
  // Insider): nothing is locked in, so say nothing.
  if (preorder.percent <= 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {preorder.gifts.length ? (
        <ul className="flex flex-col gap-0.5 font-grotesk text-[length:max(0.75rem,11px)] text-onwei-blue">
          {preorder.gifts.map((gift) => (
            <li key={`${gift.variantId}-${gift.reason}`}>
              Free: {gift.reason}
              {gift.quantity > 1 ? ` × ${gift.quantity}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue/70">
        {preorder.tierLabel}, {preorder.percent}% off, locked in today. Paid in
        full now, and it ships with its gifts as soon as it&apos;s ready.
      </p>
    </div>
  );
}
