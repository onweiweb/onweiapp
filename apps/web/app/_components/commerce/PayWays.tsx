"use client";

import type { CartView } from "@onwei/core";
import type { PaymentChoice } from "@onwei/core/payment-choice";
import { rupees } from "../../../lib/messages/commerce";

const BUTTON =
  "flex min-h-12 w-full items-center justify-center rounded-full px-6 py-2 text-center font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] disabled:opacity-60 aria-disabled:opacity-60";
const MAIN = `${BUTTON} bg-onwei-blue text-onwei-beige`;
const OTHER = `${BUTTON} border border-onwei-blue bg-onwei-white text-onwei-blue`;

export interface PayWay {
  choice: PaymentChoice;
  label: string;
  /** Side-by-side buttons: a small line, then the amount under it. */
  title: string;
  amount: string;
  /** Cash ways: what's paid now and at the door, for the order summary. */
  split?: { now: number; onDelivery: number; fee: number };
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
    {
      choice: "RAZORPAY",
      label: `Pay ${rupees(total)}`,
      title: "Pay now",
      amount: rupees(total),
    },
    ...(cashHere && cart.cash.partCod === null
      ? [
          {
            choice: "PART_COD" as const,
            label: `Pay ${rupees(partNow)} now, rest on delivery`,
            title: "Partial COD",
            amount: `${rupees(partNow)} now`,
            split: {
              now: partNow,
              onDelivery: partTotal - partNow,
              fee: terms.partCodFee,
            },
          },
        ]
      : []),
    ...(cashHere && cart.cash.cod === null
      ? [
          {
            choice: "COD" as const,
            label: `Cash on delivery - ${rupees(codTotal)}`,
            title: "Cash on delivery",
            amount: rupees(codTotal),
            split: { now: 0, onDelivery: codTotal, fee: terms.codFee },
          },
        ]
      : []),
  ];
}

/** Half-width button text: the way in small type, the amount under it. */
function stacked(way: PayWay) {
  return (
    <span className="flex flex-col items-center gap-0.5">
      <span className="text-[length:max(0.6875rem,10px)] tracking-[0.06em] opacity-80">
        {way.title}
      </span>
      <span className="text-[length:max(1rem,14px)] tracking-normal">
        {way.amount}
      </span>
    </span>
  );
}

/**
 * One button per way to pay at checkout (owner, 2026-12-16: buttons, not a
 * choice to tick first). `onPay` places the order. The bag has one Checkout
 * button instead (owner, 2026-12-24).
 */
export function PayWays({
  ways,
  primary = "RAZORPAY",
  onPay,
  working,
  disabled,
  compactOnPhone = false,
  sideBySide = false,
}: {
  ways: PayWay[];
  /** The filled button (the shopper's earlier pick, else online). */
  primary?: PaymentChoice;
  onPay: (choice: PaymentChoice) => void;
  /** The way whose payment is being opened. */
  working: PaymentChoice | null;
  disabled: boolean;
  /**
   * Checkout on phones (owner, 2026-12-23: the pinned panel took 40% of the
   * screen): closer together below 768px. No notes under the buttons
   * anywhere (owner, 2026-12-24): each button carries its amount.
   */
  compactOnPhone?: boolean;
  /**
   * Checkout (owner, 2026-12-23): two buttons side by side, so the pinned
   * panel stays one row. With three, online takes the full first row.
   */
  sideBySide?: boolean;
}) {
  const filled = ways.some((w) => w.choice === primary) ? primary : "RAZORPAY";
  return (
    <div
      className={`${sideBySide ? "grid grid-cols-2" : "flex flex-col"} ${compactOnPhone ? "gap-2 max-desk:gap-1.5" : "gap-2"}`}
    >
      {ways.map((way, index) => {
        // With three ways, online takes the full first row, on one line.
        const wide = sideBySide && ways.length % 2 === 1 && index === 0;
        const style = `${way.choice === filled ? MAIN : OTHER}${sideBySide && !wide ? " min-h-14 px-3 leading-[1.15]" : ""}`;
        return (
          <div
            key={way.choice}
            className={`flex min-w-0 flex-col gap-1 ${wide ? "col-span-2" : ""}`}
          >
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
                : sideBySide && !wide
                  ? stacked(way)
                  : way.label}
            </button>
          </div>
        );
      })}
    </div>
  );
}
