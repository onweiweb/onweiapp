"use client";

import type { CartView } from "@onwei/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { useCart } from "./CartProvider";
import { payWaysFor } from "./PayWays";
import { SignInPanel } from "./SignInPanel";

const BUTTON =
  "flex h-12 w-full items-center justify-center rounded-full bg-onwei-blue px-6 font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] text-onwei-beige aria-disabled:opacity-60";

/**
 * The small line under Checkout: the cash way that's on for this bag, so
 * "COD" never promises nothing-now when only part payment is on (owner,
 * 2026-12-24).
 */
export function cashLine(cart: CartView): string | null {
  const ways = payWaysFor(cart);
  if (ways.some((w) => w.choice === "COD")) return "Cash on delivery available";
  const part = ways.find((w) => w.choice === "PART_COD");
  return part ? `Partial COD: ${part.amount}, rest on delivery` : null;
}

/**
 * The bag's pinned bottom: one Checkout button (owner, 2026-12-24: the way to
 * pay is picked once, at checkout, by the address and the final amount).
 * Under it, a small line on cash on delivery or part payment when either is
 * on for this bag. Everything else (`details`: items, suggestions, totals,
 * codes) scrolls above.
 *
 * Signed out (owner, 2026-12-23): Checkout asks for the OTP right here, then
 * opens checkout. When signing in brings an Insider's price, the bag stays
 * so they see it, with "Yay! Your Insider perks are added" (owner,
 * 2026-12-24); otherwise checkout opens straight away.
 */
export function BagPay({
  cart,
  onLeave,
  details,
}: {
  cart: CartView;
  /** Closes the bag (going to checkout). */
  onLeave: () => void;
  /** The scrolling part of the bag, given whether the sign-in is open. */
  details: (signingIn: boolean) => ReactNode;
}) {
  const router = useRouter();
  const { session, updating } = useCart();
  const signedIn = Boolean(session?.signedIn);
  // Signed out: the bag as it was when Checkout was tapped, while the code
  // is asked for here.
  const [signInFrom, setSignInFrom] = useState<CartView | null>(null);
  const [perks, setPerks] = useState(false);
  // Back from the sign-in: the button eases back in.
  const [cameBack, setCameBack] = useState(false);
  const line = cart.canCheckout ? cashLine(cart) : null;

  function goToCheckout() {
    onLeave();
    router.push("/checkout");
  }

  async function afterSignIn(before: CartView) {
    const priced = await fetch("/api/cart?payment=RAZORPAY")
      .then((r) => r.json() as Promise<{ ok: boolean; cart: CartView }>)
      .then((data) => (data.ok ? data.cart : null))
      .catch(() => null);
    setSignInFrom(null);
    if (priced?.insider?.applied && !before.insider?.applied) {
      setPerks(true);
      setCameBack(true);
      return;
    }
    goToCheckout();
  }

  return (
    <>
      <BagScroll>{details(signInFrom !== null)}</BagScroll>
      <BagFooter>
        {perks ? (
          // A small pill, not a message (owner, 2026-12-23).
          <p
            role="status"
            className="ui-pop flex items-center gap-1.5 self-start rounded-full bg-onwei-green px-3 py-1 font-grotesk text-[length:max(0.75rem,11px)] font-semibold text-onwei-blue"
          >
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="size-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 8.5 6.5 12 13 4.5" />
            </svg>
            Yay! Your Insider perks are added <span aria-hidden>🥳</span>
          </p>
        ) : null}

        {signInFrom ? (
          <div className="rise-short flex flex-col gap-2">
            <SignInPanel onDone={() => afterSignIn(signInFrom)} />
            <button
              type="button"
              onClick={() => {
                setSignInFrom(null);
                setCameBack(true);
              }}
              className="self-center font-grotesk text-[length:max(0.75rem,11px)] underline underline-offset-2"
            >
              Back
            </button>
          </div>
        ) : (
          <div
            className={`flex flex-col gap-1.5 ${cameBack ? "rise-short" : ""}`}
          >
            {signedIn ? (
              <Link
                href="/checkout"
                aria-disabled={updating}
                data-no-loader={updating ? "" : undefined}
                onClick={(event) => {
                  // Wait for the new total before leaving.
                  if (updating) {
                    event.preventDefault();
                    return;
                  }
                  onLeave();
                }}
                className={BUTTON}
              >
                Checkout
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setSignInFrom(cart)}
                className={BUTTON}
              >
                Checkout
              </button>
            )}
            {line ? (
              <p className="text-center font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue/80">
                {line}
              </p>
            ) : null}
          </div>
        )}
      </BagFooter>
    </>
  );
}

/** The bag's scrolling part: items, suggestions, then the order details. */
export function BagScroll({ children }: { children: ReactNode }) {
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="flex flex-col gap-6 px-6 py-6 desk:px-8">{children}</div>
    </div>
  );
}

/** The bag's pinned bottom: just the way to pay. */
export function BagFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-onwei-blue bg-onwei-beige px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 desk:px-8">
      {children}
    </div>
  );
}
