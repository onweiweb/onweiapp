"use client";

import type { CartView } from "@onwei/core";
import type { PaymentChoice } from "@onwei/core/payment-choice";
import { metaCartData } from "@onwei/core/meta-shop";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { track } from "../../../lib/analytics/track";
import { metaTrackWithServer } from "../../../lib/analytics/metaPixel";
import { CHECKOUT_ERRORS, rupees } from "../../../lib/messages/commerce";
import { useCart } from "./CartProvider";
import { placeAndPay } from "./placeAndPay";

const BUTTON =
  "flex min-h-12 w-full items-center justify-center rounded-full px-6 py-2 text-center font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] disabled:opacity-60";
const MAIN = `${BUTTON} bg-onwei-blue text-onwei-beige`;
const OTHER = `${BUTTON} border border-onwei-blue bg-onwei-white text-onwei-blue`;

interface Quick {
  address: {
    id: string;
    fullName: string;
    phone: string;
    city: string;
    postalCode: string;
  } | null;
  email: string | null;
  name: string | null;
  phone: string | null;
}

const PAY_PARAM: Record<PaymentChoice, string> = {
  RAZORPAY: "online",
  PART_COD: "part",
  COD: "cod",
};

/**
 * One button per way to pay, in the bag (owner, 2026-12-16: fewer steps,
 * less drop off; buttons, not a choice to tick first). With a saved address
 * and an email a button pays from here; without them it goes to checkout
 * with that way already picked. Ways that can't be used for this bag (off,
 * outside the limits) aren't shown.
 * No Figma frame: layout approved by the owner the same day, in the bag's
 * style.
 */
export function BagPay({
  cart,
  onLeave,
}: {
  cart: CartView;
  /** Closes the bag (going to checkout or to the success page). */
  onLeave: () => void;
}) {
  const router = useRouter();
  const { session, updating, refresh } = useCart();
  // Which button is working (its label says so).
  const [working, setWorking] = useState<PaymentChoice | null>(null);
  const [quick, setQuick] = useState<Quick | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signedIn = Boolean(session?.signedIn);

  // The saved address and order email, once signed in.
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    fetch("/api/checkout/quick")
      .then((r) => r.json() as Promise<{ ok: boolean } & Quick>)
      .then((data) => {
        if (live) setQuick(data.ok ? data : null);
      })
      .catch(() => {
        if (live) setQuick(null);
      });
    return () => {
      live = false;
    };
  }, [signedIn]);

  const total = cart.pricing.total;
  const terms = cart.cashTerms;
  const partTotal = total + terms.partCodFee;
  const partNow = Math.min(terms.partCodAdvance, partTotal);
  const codTotal = total + terms.codFee;
  const ready =
    signedIn && quick?.address && quick.email && cart.canCheckout
      ? quick
      : null;
  // The ways to pay this bag, online first.
  const ways: { choice: PaymentChoice; label: string; note: string | null }[] =
    [
      {
        choice: "RAZORPAY",
        // Just the amount (owner, 2026-12-16): the cash buttons say "now"
        // and "on delivery", so this one needs no "online".
        label: `Pay ${rupees(total)}`,
        note: null,
      },
      ...(cart.cash.partCod === null
        ? [
            {
              choice: "PART_COD" as const,
              label: `Pay ${rupees(partNow)} now, rest on delivery`,
              note: `${rupees(partTotal - partNow)} in cash or UPI when it arrives`,
            },
          ]
        : []),
      ...(cart.cash.cod === null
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

  async function payHere(chosen: PaymentChoice) {
    if (!ready?.address || !ready.email) return;
    setWorking(chosen);
    setError(null);
    // The bag priced for this payment (its fee), as checkout does.
    const priced = (await fetch(`/api/cart?payment=${chosen}`)
      .then((r) => r.json())
      .catch(() => null)) as { ok: boolean; cart: CartView } | null;
    if (!priced?.ok) {
      setWorking(null);
      setError(CHECKOUT_ERRORS.NETWORK!);
      return;
    }
    track("checkout_started", {
      item_count: priced.cart.itemCount,
      total: priced.cart.pricing.total,
      from: "bag",
    });
    metaTrackWithServer(
      { event: "InitiateCheckout" },
      metaCartData(priced.cart.lines, priced.cart.pricing.total),
    );
    const result = await placeAndPay({
      view: priced.cart,
      addressId: ready.address.id,
      email: ready.email,
      method: chosen,
      prefill: {
        name: ready.address.fullName || ready.name,
        email: ready.email,
        contact: ready.address.phone || ready.phone,
      },
      onPlacedCod: (orderNumber) => {
        onLeave();
        void refresh();
        router.push(`/checkout/success?order=${orderNumber}`);
      },
    });
    if (!result.ok) {
      setWorking(null);
      setError(CHECKOUT_ERRORS[result.reason] ?? CHECKOUT_ERRORS.NETWORK!);
      void refresh();
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {ready?.address ? (
        <p className="font-grotesk text-[length:max(0.75rem,11px)] text-onwei-blue">
          Delivering to {ready.address.fullName}, {ready.address.city}{" "}
          {ready.address.postalCode} ·{" "}
          <Link
            href="/checkout"
            onClick={onLeave}
            className="underline underline-offset-2"
          >
            Change
          </Link>
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-[0.75rem] bg-onwei-blue px-4 py-2 font-grotesk text-[length:max(0.75rem,11px)] text-onwei-beige"
        >
          {error}{" "}
          <Link
            href="/checkout"
            onClick={onLeave}
            className="underline underline-offset-2"
          >
            Go to checkout
          </Link>
        </p>
      ) : null}

      {!cart.canCheckout ? (
        // Insider week, signed out: sign in (or the Insiders pop-up) at
        // checkout first.
        <Link href="/checkout" onClick={onLeave} className={MAIN}>
          {signedIn ? "Continue to checkout" : "Sign in to check out"}
        </Link>
      ) : (
        ways.map((way, index) => (
          <div key={way.choice} className="flex flex-col gap-1">
            {ready ? (
              <button
                type="button"
                disabled={working !== null || updating}
                onClick={() => payHere(way.choice)}
                className={index === 0 ? MAIN : OTHER}
              >
                {working === way.choice
                  ? way.choice === "COD"
                    ? "Placing your order..."
                    : "Opening payment..."
                  : way.label}
              </button>
            ) : (
              <Link
                href={`/checkout?pay=${PAY_PARAM[way.choice]}`}
                aria-disabled={updating}
                data-no-loader={updating ? "" : undefined}
                onClick={(event) => {
                  // Wait for the new total before leaving the bag.
                  if (updating) {
                    event.preventDefault();
                    return;
                  }
                  onLeave();
                }}
                className={index === 0 ? MAIN : OTHER}
              >
                {way.label}
              </Link>
            )}
            {way.note ? (
              <p className="text-center font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue/80">
                {way.note}
              </p>
            ) : null}
          </div>
        ))
      )}
    </div>
  );
}
