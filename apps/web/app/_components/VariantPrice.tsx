"use client";

import Link from "next/link";
import { track } from "../../lib/analytics/track";
import { useCart } from "./commerce/CartProvider";
import { useProductVariant } from "./ProductVariantContext";

/** One variant's price block, formatted on the server. */
export interface PriceBlock {
  selling: string;
  /** Struck-through MRP; null when nothing is off. */
  mrp: string | null;
  percentOff: number;
  /** Insider price; null when Insiders pay the same. */
  insider: string | null;
  insiderPercent: number;
  /** "Insider week, 20% off" or "extra 5% off for Onwei Insiders". */
  insiderNote?: string | null;
  /** Whole percent the Insider price is below the full price. */
  insiderPercentOff?: number;
  /** The full price (MRP), formatted. */
  fullPrice?: string;
}

/**
 * Under the Insider price (owner, 2026-12-22: shoppers didn't know how to
 * join, and few look in the top menu). A signed-in Insider sees that the
 * price is theirs instead, at the same height, so nothing moves. About 44px
 * tall with space above and below (owner, 2026-12-22: avoid mis-taps). The
 * tax line stays below it.
 */
function InsiderJoin() {
  const { session } = useCart();
  if (session?.insider)
    return (
      <p className="my-2 flex min-h-[2.75rem] items-center font-grotesk text-[length:max(0.8125rem,11px)] font-semibold text-onwei-blue">
        You get the Insider price <span aria-hidden>✓</span>
      </p>
    );
  return (
    <Link
      href="/insiders"
      onClick={() => track("insider_join_clicked", { from: "product_price" })}
      className="ui-btn my-2 inline-flex min-h-[2.75rem] w-fit items-center gap-2 rounded-full bg-onwei-green px-5 font-grotesk text-[length:max(0.875rem,12px)] font-bold uppercase leading-none tracking-[0.04em] text-onwei-blue"
    >
      Become an Insider <span aria-hidden>→</span>
    </Link>
  );
}

// Client feedback 2026-12-09: today's price large, the MRP struck through
// with the % off, and the Insider price on its own line.
export function VariantPrice({
  blocks,
}: {
  blocks?: Record<string, PriceBlock>;
}) {
  const { selectedVariant, formattedPrices } = useProductVariant();
  const block = blocks?.[selectedVariant.id];
  if (!block) {
    return (
      <p className="font-display text-[1.25rem] font-medium text-onwei-blue">
        {formattedPrices[selectedVariant.id]}
      </p>
    );
  }
  // Owner, 2026-12-10: when only Insiders get a lower price (Insider week),
  // that price leads, with the full price struck through and the % off, so
  // the saving is clear. Everyone else's price sits under it.
  if (!block.mrp && block.insider && block.fullPrice) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="font-display text-[1.75rem] font-bold leading-none text-onwei-blue">
            {block.insider}
          </p>
          <p className="font-display text-[length:max(1rem,13px)] text-onwei-blue/60 line-through">
            MRP {block.fullPrice}
          </p>
          {block.insiderPercentOff ? (
            <span className="rounded-full bg-onwei-green px-2.5 py-1 font-grotesk text-[length:max(0.75rem,11px)] font-semibold uppercase leading-none text-onwei-blue">
              {block.insiderPercentOff}% off
            </span>
          ) : null}
        </div>
        <p className="font-grotesk text-[length:max(0.875rem,12px)] text-onwei-blue">
          Insider price
          {block.insiderNote ? (
            <span className="font-semibold"> ({block.insiderNote})</span>
          ) : null}
        </p>
        <InsiderJoin />
        <p className="font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue/60">
          Inclusive of all taxes
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="font-display text-[1.75rem] font-bold leading-none text-onwei-blue">
          {block.selling}
        </p>
        {block.mrp ? (
          <>
            <p className="font-display text-[length:max(1rem,13px)] text-onwei-blue/60 line-through">
              MRP {block.mrp}
            </p>
            <span className="rounded-full bg-onwei-green px-2.5 py-1 font-grotesk text-[length:max(0.75rem,11px)] font-semibold uppercase leading-none text-onwei-blue">
              {block.percentOff}% off
            </span>
          </>
        ) : null}
      </div>
      {block.insider ? (
        <p className="font-grotesk text-[length:max(0.875rem,12px)] text-onwei-blue">
          Insider price <span className="font-semibold">{block.insider}</span>
          {block.insiderNote ? (
            <span className="font-semibold"> ({block.insiderNote})</span>
          ) : null}
        </p>
      ) : null}
      {block.insider ? <InsiderJoin /> : null}
      <p className="font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue/60">
        Inclusive of all taxes
      </p>
    </div>
  );
}
