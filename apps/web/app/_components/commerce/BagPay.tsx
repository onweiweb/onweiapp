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
import { SignInPanel } from "./SignInPanel";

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
 *
 * Signed out (owner, 2026-12-23: a page for checkout, then the code, then
 * the bag again and pay again was too many steps): a pay button asks for the
 * code right here. With a saved address the payment then opens for the way
 * they tapped; without one, checkout opens with that way picked.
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
  /** Given whether the bag's own sign-in is open. */
  details: (signingIn: boolean) => ReactNode;
}) {
  const router = useRouter();
  const { session, updating, refresh } = useCart();
  // Which button is working (its label says so).
  const [working, setWorking] = useState<PaymentChoice | null>(null);
  const [quick, setQuick] = useState<Quick | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signedIn = Boolean(session?.signedIn);
  // Signed out: the way they tapped, while the code is asked for here.
  // The bag as it was then, to tell whether signing in changed it.
  const [signInFor, setSignInFor] = useState<{
    choice: PaymentChoice;
    before: CartView;
  } | null>(null);
  // Signing in changed the bag (saved items, the Insider price): they look
  // at it before paying. Only an Insider's new price gets a word (owner,
  // 2026-12-24); other changes just show in the bag.
  const [perks, setPerks] = useState(false);
  // Back from the sign-in: the pay buttons ease back in.
  const [cameBack, setCameBack] = useState(false);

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

  async function payHere(chosen: PaymentChoice, saved: Quick | null = ready) {
    if (!saved?.address || !saved.email) return;
    const address = saved.address;
    const email = saved.email;
    setWorking(chosen);
    setPerks(false);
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
      addressId: address.id,
      email,
      method: chosen,
      prefill: {
        name: address.fullName || saved.name,
        email,
        contact: address.phone || saved.phone,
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

  function goToCheckout(chosen: PaymentChoice) {
    onLeave();
    router.push(`/checkout?pay=${PAY_PARAM[chosen]}`);
  }

  // After the code: pay straight away when nothing needs a look first.
  async function afterSignIn(chosen: PaymentChoice, before: CartView) {
    const [saved, priced] = await Promise.all([
      fetch("/api/checkout/quick")
        .then((r) => r.json() as Promise<{ ok: boolean } & Quick>)
        .then((data) => (data.ok ? data : null))
        .catch(() => null),
      fetch("/api/cart?payment=RAZORPAY")
        .then((r) => r.json() as Promise<{ ok: boolean; cart: CartView }>)
        .then((data) => (data.ok ? data.cart : null))
        .catch(() => null),
    ]);
    setSignInFor(null);
    setQuick(saved);
    // Insider week and not an Insider: checkout says so.
    if (!priced || !priced.canCheckout) return goToCheckout(chosen);
    const same =
      priced.itemCount === before.itemCount &&
      priced.pricing.total - priced.pricing.codFee ===
        before.pricing.total - before.pricing.codFee;
    if (!same) {
      setPerks(Boolean(priced.insider?.applied && !before.insider?.applied));
      return;
    }
    if (!saved?.address || !saved.email) return goToCheckout(chosen);
    // Not awaited: the sign-in cover lifts while the payment opens.
    void payHere(chosen, saved);
  }

  return (
    <>
      <BagScroll>{details(signInFor !== null)}</BagScroll>
      <BagFooter>
        {ready?.address ? (
          // The full address, pinned by the pay buttons (owner, 2026-12-23:
          // name and city alone didn't say which address). A long street is
          // cut at two lines so the buttons stay in view.
          <div className="flex flex-col gap-1.5 border-b border-onwei-blue/25 pb-2.5 font-grotesk text-[length:max(0.75rem,11px)] leading-[1.4] text-onwei-blue">
            <div className="flex items-baseline justify-between gap-3 border-b border-onwei-blue/25 pb-1">
              <p className="text-[length:max(0.625rem,10px)] font-bold uppercase tracking-[0.06em]">
                Delivering to
              </p>
              <Link
                href="/checkout"
                onClick={onLeave}
                className="shrink-0 underline underline-offset-2"
              >
                Change
              </Link>
            </div>
            <div className="min-w-0">
              <p className="font-semibold">{ready.address.fullName}</p>
              <p className="line-clamp-2">
                {ready.address.line1}
                {ready.address.line2 ? `, ${ready.address.line2}` : ""}
              </p>
              <p>
                {ready.address.city}, {ready.address.state}{" "}
                {ready.address.postalCode}
              </p>
            </div>
          </div>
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

        {signInFor ? (
          <div className="rise-short flex flex-col gap-2">
            <SignInPanel
              onDone={() => afterSignIn(signInFor.choice, signInFor.before)}
            />
            <button
              type="button"
              onClick={() => {
                setSignInFor(null);
                setCameBack(true);
              }}
              className="self-center font-grotesk text-[length:max(0.75rem,11px)] underline underline-offset-2"
            >
              Back
            </button>
          </div>
        ) : !cart.canCheckout ? (
          signedIn ? (
            <Link href="/checkout" onClick={onLeave} className={SIGN_IN}>
              Continue to checkout
            </Link>
          ) : (
            // Insider week, signed out: the code here, then checkout says
            // whether they can pre-order.
            <button
              type="button"
              onClick={() => setSignInFor({ choice: "RAZORPAY", before: cart })}
              className={SIGN_IN}
            >
              Sign in to check out
            </button>
          )
        ) : (
          <div className={cameBack ? "rise-short" : ""}>
            <PayWays
              ways={ways}
              working={working}
              disabled={updating}
              onPay={
                ready
                  ? payHere
                  : signedIn
                    ? undefined
                    : (choice) => setSignInFor({ choice, before: cart })
              }
              linkFor={(choice) => `/checkout?pay=${PAY_PARAM[choice]}`}
              onLeave={onLeave}
              compact
            />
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
