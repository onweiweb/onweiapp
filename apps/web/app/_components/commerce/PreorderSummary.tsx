import type { CartPreorder } from "@onwei/core";

// Under the bag and checkout totals while a pre-order lap runs: the gifts and
// the lap discount locked in. Paid in full today. No Figma frame; styled like
// the totals above it (design approved 2026-11-26).
export function PreorderSummary({ preorder }: { preorder: CartPreorder }) {
  // Only the free gifts (owner, 2026-12-10: the "locked in today" line was
  // dropped; the lap discount already shows in the totals).
  if (preorder.gifts.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {preorder.gifts.length ? (
        <ul className="flex flex-col gap-1.5">
          {preorder.gifts.map((gift) => (
            <li
              key={`${gift.variantId}-${gift.reason}`}
              className="flex items-center gap-2 rounded-[0.75rem] bg-onwei-blue px-3 py-2 font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-beige"
            >
              <span className="shrink-0 rounded-full bg-onwei-green px-2 py-0.5 text-[length:max(0.625rem,9px)] font-bold uppercase tracking-[0.06em] text-onwei-blue">
                Free
              </span>
              <span className="font-medium">
                {/* The gift by its product name, as in the order summary
                    (owner, 2026-12-10), not "Goodies worth ₹2,500". */}
                {gift.itemLabel}
                {gift.quantity > 1 ? ` × ${gift.quantity}` : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
