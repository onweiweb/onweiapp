"use client";

import { useCart } from "./CartProvider";

const BOX =
  "flex flex-col gap-2 rounded-[0.75rem] border border-onwei-blue px-3 py-2.5 font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-blue";

/**
 * A signed-in Insider's code, ticked, above the pay button in the bag and at
 * checkout, with a word when the discount isn't used on this order. Owner,
 * 2026-12-24: no "Insider? Log in to grab your Insider discount." prompt for
 * anyone else; signing in to pay applies the Insider offer on its own.
 */
export function InsiderBox() {
  const { cart, setInsider, busy } = useCart();
  if (!cart) return null;

  if (cart.insider) {
    const insider = cart.insider;
    const gift = cart.preorder?.gifts.find((g) => g.reason === "Insider gift");
    if (insider.lap) {
      return (
        <div className={`${BOX} border-transparent bg-onwei-green`}>
          <div className="flex items-center justify-between gap-3">
            <span className="font-bold tracking-[0.04em]">
              {insider.code} <span aria-hidden>✓</span>
              <span className="sr-only">Insider ID</span>
            </span>
            <span className="text-[length:max(0.75rem,11px)] uppercase">
              Applied
            </span>
          </div>
        </div>
      );
    }
    return (
      <div className={`${BOX} border-transparent bg-onwei-green`}>
        <div className="flex items-center justify-between gap-3">
          <span className="font-bold tracking-[0.04em]">
            {insider.code} <span aria-hidden>✓</span>
            <span className="sr-only">Insider ID</span>
          </span>
          <span className="text-[length:max(0.75rem,11px)] uppercase">
            {insider.applied
              ? "Applied"
              : insider.switchedOn
                ? "Not used"
                : "Off"}
          </span>
        </div>
        {/* Applied: the code and a tick are enough, the totals list the
            discount (owner, 2026-12-16). Only the gift needs a word. */}
        {insider.applied ? (
          gift ? (
            <p>Plus a free {gift.itemLabel}.</p>
          ) : null
        ) : (
          <p>
            {insider.switchedOn && insider.blockedBy
              ? `Your Insider ${insider.percent}% can't be used with ${insider.blockedBy}. We kept the bigger saving.`
              : "Insider discount isn't available on this order."}
          </p>
        )}
        {!insider.switchedOn ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => setInsider(true)}
            className="w-fit underline underline-offset-2"
          >
            Use my Insider offer
          </button>
        ) : null}
      </div>
    );
  }
  // Nobody else sees a box (owner, 2026-12-24): an Insider gets their
  // discount by signing in to pay, and the totals show it.
  return null;
}
