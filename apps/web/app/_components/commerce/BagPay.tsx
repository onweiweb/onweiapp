"use client";

import type { CartView } from "@onwei/core";
import type { PaymentChoice } from "@onwei/core/payment-choice";
import { metaCartData } from "@onwei/core/meta-shop";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { track } from "../../../lib/analytics/track";
import { metaTrackWithServer } from "../../../lib/analytics/metaPixel";
import { CHECKOUT_ERRORS } from "../../../lib/messages/commerce";
import { useCart } from "./CartProvider";
import { placeAndPay } from "./placeAndPay";
import { PayWays, payWaysFor } from "./PayWays";

const SIGN_IN =
  "flex h-12 w-full items-center justify-center rounded-full bg-onwei-blue px-6 font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] text-onwei-beige";

interface Quick {
  address: {
    id: string;
    fullName: string;
    phone: string;
    line1: string;
    line2: string | null;
    city: string;
    state: string;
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
 *
 * Client feedback 2026-12-22: only the pay buttons stay pinned at the bottom
 * of the bag; everything else (`details`: items, suggestions, totals, codes,
 * Insider box, and the full address) scrolls above them. A one-line
 * "Delivering to" stays by the buttons so nobody pays blind.
 */
export function BagPay({
  cart,
  onLeave,
  details,
}: {
  cart: CartView;
  /** Closes the bag (going to checkout or to the success page). */
  onLeave: () => void;
  /** The scrolling part of the bag, shown above the pinned buttons. */
  details: ReactNode;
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

  const ready =
    signedIn && quick?.address && quick.email && cart.canCheckout
      ? quick
      : null;
  const ways = payWaysFor(cart);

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
    <>
      <BagScroll>
        {details}
        {ready?.address ? (
          // The full address, as checkout shows it (owner, 2026-12-17: name
          // and city alone didn't say which address).
          <div className="flex items-start justify-between gap-3 rounded-[0.75rem] border border-onwei-blue/30 bg-onwei-white px-4 py-2 font-grotesk text-onwei-blue">
            <div className="min-w-0 text-[length:max(0.8125rem,11px)] leading-[1.45]">
              <p className="text-[length:max(0.6875rem,10px)] font-bold uppercase tracking-[0.06em]">
                Delivering to
              </p>
              <p className="font-semibold">{ready.address.fullName}</p>
              <p>
                {ready.address.line1}
                {ready.address.line2 ? `, ${ready.address.line2}` : ""}
              </p>
              <p>
                {ready.address.city}, {ready.address.state}{" "}
                {ready.address.postalCode}
              </p>
            </div>
            <Link
              href="/checkout"
              onClick={onLeave}
              className="shrink-0 text-[length:max(0.75rem,11px)] underline underline-offset-2"
            >
              Change
            </Link>
          </div>
        ) : null}
      </BagScroll>
      <BagFooter>
        {ready?.address ? (
          <p className="flex justify-between gap-3 font-grotesk text-[length:max(0.75rem,11px)] text-onwei-blue">
            <span className="min-w-0 truncate">
              Delivering to {ready.address.fullName}, {ready.address.city}{" "}
              {ready.address.postalCode}
            </span>
            <Link
              href="/checkout"
              onClick={onLeave}
              className="shrink-0 underline underline-offset-2"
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
          <Link href="/checkout" onClick={onLeave} className={SIGN_IN}>
            {signedIn ? "Continue to checkout" : "Sign in to check out"}
          </Link>
        ) : (
          <PayWays
            ways={ways}
            working={working}
            disabled={updating}
            onPay={ready ? payHere : undefined}
            linkFor={(choice) => `/checkout?pay=${PAY_PARAM[choice]}`}
            onLeave={onLeave}
            compact
          />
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
