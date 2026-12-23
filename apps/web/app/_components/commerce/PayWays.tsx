"use client";

import type { CartView } from "@onwei/core";
import type { PaymentChoice } from "@onwei/core/payment-choice";
import Link from "next/link";
import { rupees } from "../../../lib/messages/commerce";

const BUTTON =
  "flex min-h-12 w-full items-center justify-center rounded-full px-6 py-2 text-center font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] disabled:opacity-60 aria-disabled:opacity-60";
const MAIN = `${BUTTON} bg-onwei-blue text-onwei-beige`;
const OTHER = `${BUTTON} border border-onwei-blue bg-onwei-white text-onwei-blue`;

export interface PayWay {
  choice: PaymentChoice;
  label: string;
  note: string | null;
}

/**
 * The ways to pay a bag, online first, each with its own amount. A cash way
 * that's off or can't be used for this bag (limits, a code) is left out.
 * Works from any priced view: the cash fee it was priced with is taken off.
 */
export function payWaysFor(
  cart: CartView,
  options: { codOffHere?: boolean } = {},
): PayWay[] {
  const total = cart.pricing.total - cart.pricing.codFee;
  const terms = cart.cashTerms;
  const partTotal = total + terms.partCodFee;
  const partNow = Math.min(terms.partCodAdvance, partTotal);
  const codTotal = total + terms.codFee;
  const cashHere = !options.codOffHere;
  return [
    // Just the amount (owner, 2026-12-16): the cash buttons say "now" and
    // "on delivery", so this one needs no "online".
    { choice: "RAZORPAY", label: `Pay ${rupees(total)}`, note: null },
    ...(cashHere && cart.cash.partCod === null
      ? [
          {
            choice: "PART_COD" as const,
            label: `Pay ${rupees(partNow)} now, rest on delivery`,
            note: `${rupees(partTotal - partNow)} in cash or UPI when it arrives`,
          },
        ]
      : []),
    ...(cashHere && cart.cash.cod === null
      ? [
          {
            choice: "COD" as const,
            label: `Cash on delivery - ${rupees(codTotal)}`,
            note:
              terms.codFee > 0
                ? `Includes a ${rupees(terms.codFee)} cash on delivery fee`
                : null,
          },
        ]
      : []),
  ];
}

/**
 * One button per way to pay (owner, 2026-12-16: buttons, not a choice to
 * tick first), shared by the bag and checkout. `onPay` places the order;
 * without it each button links to checkout with that way picked.
 */
export function PayWays({
  ways,
  primary = "RAZORPAY",
  onPay,
  working,
  disabled,
  linkFor,
  onLeave,
  compact = false,
}: {
  ways: PayWay[];
  /** The filled button (the shopper's earlier pick, else online). */
  primary?: PaymentChoice;
  onPay?: (choice: PaymentChoice) => void;
  /** The way whose payment is being opened. */
  working: PaymentChoice | null;
  disabled: boolean;
  /** Without onPay: where each button goes. */
  linkFor?: (choice: PaymentChoice) => string;
  onLeave?: () => void;
  /**
   * The bag's pinned buttons (client feedback 2026-12-22): closer together and
   * without the small notes, so they take little of a phone screen. The
   * amounts are in the labels; the bag's totals show the rest.
   */
  compact?: boolean;
}) {
  const filled = ways.some((w) => w.choice === primary) ? primary : "RAZORPAY";
  return (
    <div className={`flex flex-col ${compact ? "gap-1.5" : "gap-2"}`}>
      {ways.map((way) => {
        const style = way.choice === filled ? MAIN : OTHER;
        return (
          <div key={way.choice} className="flex flex-col gap-1">
            {onPay ? (
              <button
                type="button"
                disabled={disabled || working !== null}
                onClick={() => onPay(way.choice)}
                className={style}
              >
                {working === way.choice
                  ? way.choice === "COD"
                    ? "Placing your order..."
                    : "Opening payment..."
                  : way.label}
              </button>
            ) : (
              <Link
                href={linkFor?.(way.choice) ?? "/checkout"}
                aria-disabled={disabled}
                data-no-loader={disabled ? "" : undefined}
                onClick={(event) => {
                  // Wait for the new total before leaving.
                  if (disabled) {
                    event.preventDefault();
                    return;
                  }
                  onLeave?.();
                }}
                className={style}
              >
                {way.label}
              </Link>
            )}
            {way.note && !compact ? (
              <p className="text-center font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue/80">
                {way.note}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
