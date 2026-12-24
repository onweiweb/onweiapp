"use client";

import type { AddressView, CartView } from "@onwei/core";
import type { PaymentChoice } from "@onwei/core/payment-choice";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AddressForm,
  type AddressPrefill,
} from "@/_components/commerce/AddressForm";
import { CodeBox } from "@/_components/commerce/CartDrawer";
import { SummaryThumb } from "@/_components/commerce/SummaryThumb";
import { EdgeTab } from "@/_components/EdgeTab";
import { MrpOff } from "@/_components/PriceTag";
import { InsiderBox } from "@/_components/commerce/InsiderBox";
import { useCart } from "@/_components/commerce/CartProvider";
import { placeAndPay } from "@/_components/commerce/placeAndPay";
import {
  type PayWay,
  PayWays,
  payWaysFor,
} from "@/_components/commerce/PayWays";
import { SignInPanel } from "@/_components/commerce/SignInPanel";
import { InsidersOnlyPopup } from "@/_components/preorder/InsidersOnlyPopup";
import { track } from "../../../lib/analytics/track";
import { metaCartData } from "@onwei/core/meta-shop";
import { metaTrackWithServer } from "../../../lib/analytics/metaPixel";
import {
  CHECKOUT_ERRORS,
  deliveryLine,
  preorderShipLine,
  lineRupees,
  rupees,
} from "../../../lib/messages/commerce";
import { Card, CheckoutSteps } from "./parts";

type Method = PaymentChoice;

export interface CheckoutAccount {
  name: string | null;
  email: string | null;
  phone: string | null;
  /** Filled into the order email box (account email or Insider signup). */
  contactEmail?: string | null;
  /** Filled into a new address (account phone or Insider signup). */
  contactPhone?: string | null;
  /** Already agreed to WhatsApp offers: the box doesn't show again. */
  whatsAppOffers?: boolean;
}

/** The Insider discount is on this order (the summary says so in small type). */
function insiderApplied(view: CartView | null): boolean {
  return Boolean(view?.insider && (view.insider.lap || view.insider.applied));
}

function Summary({ view, ways }: { view: CartView; ways: PayWay[] }) {
  const p = view.pricing;
  const row =
    "flex justify-between gap-3 font-grotesk text-[length:max(0.8125rem,11px)]";
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[length:max(1.125rem,14px)] font-bold">
          Order summary
        </h2>
        <span className="rounded-full bg-onwei-green px-3 py-0.5 font-grotesk text-[length:max(0.6875rem,10px)] uppercase">
          {view.preorder ? "Pre-order" : "In your bag"}
        </span>
      </div>
      <ul className="flex flex-col gap-3">
        {view.lines.map((line) => (
          <li key={line.variantId} className="flex items-center gap-3">
            <SummaryThumb
              imageUrl={line.imageUrl}
              alt={line.productName}
              quantity={line.quantity}
            />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[length:max(0.875rem,12px)] font-semibold">
                {line.productName}
              </span>
              <span className="block font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue/80">
                {line.variantLabel}
              </span>
              {line.issue ? (
                <span className="block font-grotesk text-[length:max(0.6875rem,10px)] text-[#b91c1c]">
                  Sold out. Remove it from your bag.
                </span>
              ) : null}
            </span>
            {/* What this line costs after its discounts, the price before
                them struck through and the % off, as in the bag (owner,
                2026-12-23). The discounts are also listed in the totals. */}
            <span className="flex shrink-0 flex-col items-end text-right font-grotesk text-[length:max(0.8125rem,11px)]">
              {lineRupees(line.discount > 0 ? line.total : line.subtotal)}
              {line.discount > 0 ? (
                <MrpOff
                  price={line.total}
                  mrp={line.subtotal}
                  className="text-[length:max(0.6875rem,10px)]"
                />
              ) : null}
            </span>
          </li>
        ))}
        {/* Free gifts as rows like the bought items, as on the order
            summary (owner, 2026-12-11). */}
        {view.preorder?.gifts.map((gift) => (
          <li
            key={`${gift.variantId}-${gift.reason}`}
            className="flex items-center gap-3"
          >
            <SummaryThumb
              imageUrl={gift.imageUrl}
              alt={gift.itemLabel}
              quantity={gift.quantity}
              isFree
            />
            <span className="min-w-0 flex-1">
              {/* By product name, not the lap's "Goodies worth" line
                  (owner, 2026-12-10). */}
              <span className="block font-display text-[length:max(0.875rem,12px)] font-semibold">
                {gift.itemLabel}
              </span>
            </span>
            <span className="font-grotesk text-[length:max(0.8125rem,11px)]">
              Free
            </span>
          </li>
        ))}
      </ul>
      <div className="border-t border-onwei-blue pt-3">
        <CodeBox />
      </div>
      <dl className="flex flex-col gap-1.5 border-t border-onwei-blue pt-3">
        <div className={row}>
          <dt>Subtotal</dt>
          <dd>{rupees(p.subtotal)}</dd>
        </div>
        {p.discounts
          .filter((d) => d.amount > 0)
          .map((d) => (
            <div key={d.label} className={row}>
              <dt>{d.label}</dt>
              <dd>−{rupees(d.amount)}</dd>
            </div>
          ))}
        {/* The Insider ID in small type, instead of its own box (owner,
            2026-12-11). */}
        {insiderApplied(view) ? (
          <div className="-mt-1 font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue/70">
            <dt className="sr-only">Insider ID</dt>
            <dd>
              Insider ID {view.insider!.code} <span aria-hidden>✓</span> applied
            </dd>
          </div>
        ) : null}
        <div className={row}>
          <dt>Shipping</dt>
          <dd>{p.shippingFee === 0 ? "Free" : rupees(p.shippingFee)}</dd>
        </div>
        <div className={row}>
          <dt>Taxes</dt>
          <dd>Included</dd>
        </div>
      </dl>
      <div className="flex items-center justify-between border-t border-onwei-blue pt-3">
        <span className="font-display text-[length:max(1rem,13px)] font-bold">
          Total
        </span>
        <span className="font-display text-[length:max(1.375rem,18px)] font-bold">
          {rupees(p.total)}
        </span>
      </div>
      {/* The cash ways' split, said once here (owner, 2026-12-24: the
          buttons carry only the amount now). */}
      {ways
        .filter((w) => w.split)
        .map((w) => (
          <dl
            key={w.choice}
            className="-mt-1 flex flex-col gap-1 rounded-[0.75rem] border border-onwei-blue/25 px-3 py-2"
          >
            <dt className="font-grotesk text-[length:max(0.6875rem,10px)] font-bold uppercase tracking-[0.04em]">
              With {w.title}
            </dt>
            {w.split!.now > 0 ? (
              <dd className={row}>
                <span>Pay now</span>
                <span>{rupees(w.split!.now)}</span>
              </dd>
            ) : null}
            <dd className={`${row} font-bold`}>
              <span>On delivery (cash or UPI)</span>
              <span>{rupees(w.split!.onDelivery)}</span>
            </dd>
            {w.split!.fee > 0 ? (
              <dd className="font-grotesk text-[length:max(0.6875rem,10px)] text-onwei-blue/70">
                Includes a {rupees(w.split!.fee)}{" "}
                {w.choice === "COD" ? "cash on delivery" : w.title} fee.
              </dd>
            ) : null}
          </dl>
        ))}
      {p.discountTotal + p.shippingSaved > 0 ? (
        <p className="rounded-[0.75rem] bg-onwei-green px-3 py-2 text-center font-grotesk text-[length:max(0.75rem,11px)]">
          You&apos;re saving {rupees(p.discountTotal + p.shippingSaved)} on this
          order.
        </p>
      ) : null}
      {/* When it arrives sits with the order, not the address (owner,
          2026-12-11). */}
      {/* Not when the ship date is already under the heading (owner,
          2026-12-24: said twice). */}
      {preorderShipLine(view.preorder ?? null) ? null : (
        <p className="font-grotesk text-[length:max(0.75rem,11px)]">
          {deliveryLine(view.preorder ?? null)}
        </p>
      )}
    </Card>
  );
}

export function CheckoutFlow({
  signedIn,
  account,
  initialAddresses,
  cardPrefill = null,

  states,
  initialMethod = "RAZORPAY",
}: {
  signedIn: boolean;
  account: CheckoutAccount | null;
  initialAddresses: AddressView[];
  /** Their Insider card address, when it couldn't be saved as is. */
  cardPrefill?: AddressPrefill | null;

  /**
   * The filled pay button: the way picked in the bag, on the payment failed
   * page (cash on delivery) or an unpaid part payment ("pay in full").
   */
  initialMethod?: Method;
  states: readonly string[];
}) {
  const router = useRouter();
  const { cart: providerCart, refresh, refreshSession, setOpen } = useCart();
  const [insidersPopup, setInsidersPopup] = useState(true);
  const [addresses, setAddresses] = useState(initialAddresses);
  const [addressId, setAddressId] = useState<string | null>(
    initialAddresses.find((a) => a.isDefault)?.id ??
      initialAddresses[0]?.id ??
      null,
  );
  const [adding, setAdding] = useState(initialAddresses.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);
  // The open address form's save: the pay button saves it, then pays (one
  // tap, owner 2026-12-23).
  const saveAddressRef = useRef<(() => Promise<AddressView | null>) | null>(
    null,
  );
  // Order email: shown filled in with Edit; a box when there's none
  // (owner, 2026-12-10).
  const [email, setEmail] = useState(account?.contactEmail ?? "");
  const [editingEmail, setEditingEmail] = useState(!account?.contactEmail);
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  // Pay tapped without an email: say so by the field.
  const [emailMissing, setEmailMissing] = useState(false);
  const [view, setView] = useState<CartView | null>(null);
  const [loaded, setLoaded] = useState(false);
  // The way being paid (one button per way, owner 2026-12-16).
  const [placing, setPlacing] = useState<Method | null>(null);
  // Phones: the order summary at the bottom starts folded.
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Cash on delivery off for the chosen PIN (iThink's couriers don't take it).
  const [codOffForPin, setCodOffForPin] = useState(false);
  const [checkingPin, setCheckingPin] = useState(false);

  // Reload when the bag changes (codes, quantities). Priced for online:
  // each pay button shows its own amount.
  useEffect(() => {
    let alive = true;
    fetch("/api/cart?payment=RAZORPAY")
      .then(
        (response) =>
          response.json() as Promise<{
            ok: boolean;
            cart: CartView & { empty?: boolean };
          }>,
      )
      .catch(() => null)
      .then((data) => {
        if (!alive) return;
        setView(data?.ok && !data.cart.empty ? data.cart : null);
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [providerCart, signedIn]);

  useEffect(() => {
    if (view) {
      track("checkout_started", {
        item_count: view.itemCount,
        total: view.pricing.total,
      });
      // Pixel plus our server's copy (same id), so Meta counts it once even
      // when the browser's copy is blocked.
      metaTrackWithServer(
        { event: "InitiateCheckout" },
        metaCartData(view.lines, view.pricing.total),
      );
    }
    // Only once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(view)]);

  if (!signedIn) {
    return (
      <div className="mx-auto flex max-w-[30rem] flex-col gap-6">
        <CheckoutSteps current={1} />
        <Card>
          <SignInPanel
            heading="Sign in to check out"
            onDone={async () => {
              // Stay here (owner, 2026-12-23: the bag popping open again was
              // one step too many). The order summary shows any change
              // signing in made (saved items, the Insider price).
              router.refresh();
            }}
          />
        </Card>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="self-center font-grotesk text-[length:max(0.8125rem,11px)] underline underline-offset-4"
        >
          Back to your bag
        </button>
      </div>
    );
  }

  // Only trust a bag read after this sign-in: one read while signed out says
  // "not an Insider" and would show the join pop-up to a real Insider.
  if (view?.insidersOnly && !view.preorderOnly && view.signedIn === signedIn) {
    // Anyone can fill a bag; pre-order checkout is where non-Insiders are
    // stopped (client, 2026-12-09). The pop-up sits over the same message.
    return (
      <div className="mx-auto flex max-w-[34rem] flex-col items-start gap-4">
        {insidersPopup ? (
          <InsidersOnlyPopup signedIn onClose={() => setInsidersPopup(false)} />
        ) : null}
        <h1 className="font-display text-[length:max(2.5rem,30px)] font-bold uppercase leading-none">
          Pre-orders are for Insiders
        </h1>
        <p className="font-grotesk leading-[1.6]">
          Pre-orders are open to Insiders this week. Apply to join, or pre-order
          when the next lap opens.
        </p>
        <Link
          href="/insiders"
          className="ui-btn rounded-full bg-onwei-blue px-6 py-3 font-grotesk text-[length:max(0.8125rem,11px)] uppercase text-onwei-beige"
        >
          Become an Insider
        </Link>
      </div>
    );
  }

  if (view?.preorderOnly) {
    return (
      <div className="mx-auto flex max-w-[34rem] flex-col items-start gap-4">
        <h1 className="font-display text-[length:max(2.5rem,30px)] font-bold uppercase leading-none">
          Pre-orders aren&apos;t open
        </h1>
        <p className="font-grotesk leading-[1.6]">
          They reopen with the next lap.
        </p>
        <Link
          href="/collection/all"
          className="ui-btn rounded-full bg-onwei-blue px-6 py-3 font-grotesk text-[length:max(0.8125rem,11px)] uppercase text-onwei-beige"
        >
          See what&apos;s on pre-order
        </Link>
      </div>
    );
  }

  if (loaded && !view) {
    return (
      <div className="mx-auto flex max-w-[30rem] flex-col items-start gap-4">
        <h1 className="font-display text-[length:max(2.5rem,30px)] font-bold uppercase leading-none">
          Your bag is empty.
        </h1>
        <p className="font-grotesk">
          Find something you&apos;ll move in, then come back here.
        </p>
        <Link
          href="/collection/all"
          className="ui-btn rounded-full bg-onwei-blue px-6 py-3 font-grotesk text-[length:max(0.8125rem,11px)] uppercase text-onwei-beige"
        >
          Shop all
        </Link>
      </div>
    );
  }

  const addressNow = addresses.find((a) => a.id === addressId) ?? null;
  const preorder = view?.preorder ?? null;
  // One button per way to pay, as in the bag. Cash ways go when the PIN
  // can't take cash.
  const ways = view ? payWaysFor(view, { codOffHere: codOffForPin }) : [];

  /**
   * Checks the PIN can be delivered to (and takes cash on delivery). False
   * stops the payment with a message. One-page checkout (owner, 2026-12-10).
   */
  async function checkPin(
    choice: Method,
    address: AddressView,
  ): Promise<boolean> {
    setCheckingPin(true);
    const response = await fetch(
      `/api/checkout/pincode?pin=${encodeURIComponent(address.postalCode)}`,
    ).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok: boolean;
      known?: boolean;
      deliverable?: boolean;
      cod?: boolean;
    } | null;
    setCheckingPin(false);
    // No answer: carry on, the order is checked again when it's placed.
    const known = Boolean(data?.ok && data.known);
    if (known && !data?.deliverable) {
      setError(CHECKOUT_ERRORS.PIN_NOT_SERVICEABLE!);
      return false;
    }
    const codOff = known && !data?.cod;
    setCodOffForPin(codOff);
    if (codOff && choice !== "RAZORPAY") {
      setError(CHECKOUT_ERRORS.COD_NOT_AVAILABLE_HERE!);
      return false;
    }
    return true;
  }

  async function place(choice: Method) {
    if (!view) return;
    setError(null);
    // The buttons stay ready (owner, 2026-12-24: grey buttons looked
    // broken); a tap with something missing goes to it instead.
    if (!emailOk) {
      setEditingEmail(true);
      setEmailMissing(true);
      requestAnimationFrame(() => {
        const field = document.getElementById("checkout-email");
        field?.scrollIntoView({ block: "center", behavior: "smooth" });
        field?.focus({ preventScroll: true });
      });
      return;
    }
    if (!adding && !addressNow) {
      setAdding(true);
      return;
    }
    // The tapped button says it's working while the PIN is checked too.
    setPlacing(choice);
    // An open address form is saved first; its own messages show if not.
    const address = adding
      ? ((await saveAddressRef.current?.()) ?? null)
      : addressNow;
    if (!address) {
      setPlacing(null);
      return;
    }
    if (!(await checkPin(choice, address))) {
      setPlacing(null);
      return;
    }
    // Priced for this way (its fee), so the total matches what's charged.
    const priced = (await fetch(`/api/cart?payment=${choice}`)
      .then((r) => r.json())
      .catch(() => null)) as { ok: boolean; cart: CartView } | null;
    if (!priced?.ok) {
      setPlacing(null);
      setError(CHECKOUT_ERRORS.NETWORK!);
      return;
    }
    const result = await placeAndPay({
      view: priced.cart,
      addressId: address.id,
      email: email.trim(),
      method: choice,
      prefill: {
        name: address.fullName || account?.name,
        email: email.trim() || account?.contactEmail || account?.email,
        contact: address.phone || account?.phone || account?.contactPhone,
      },
      onPlacedCod: (orderNumber) => {
        void refresh();
        router.push(`/checkout/success?order=${orderNumber}`);
      },
    });
    if (!result.ok) {
      setPlacing(null);
      setError(CHECKOUT_ERRORS[result.reason] ?? CHECKOUT_ERRORS.NETWORK!);
      void refresh();
    }
  }

  return (
    <div className="grid grid-cols-1 gap-8 max-desk:pb-48 desk:grid-cols-[1fr_27.5rem] desk:gap-14">
      <div className="flex flex-col gap-6 max-desk:gap-4">
        {/* Phones: no steps bar and a one-line heading, so the form starts
            higher (owner, 2026-12-23: too much scrolling). */}
        <div className="max-desk:hidden">
          <CheckoutSteps current={1} />
        </div>
        <h1 className="font-display text-[length:max(2.5rem,30px)] font-bold uppercase leading-[0.95] max-desk:text-[length:max(1.75rem,22px)]">
          <span className="max-desk:hidden">
            {preorder ? "Pay for your pre-order" : "Checkout"}
          </span>
          <span className="desk:hidden">Checkout</span>
        </h1>
        {preorderShipLine(preorder) ? (
          <p className="-mt-3 font-grotesk text-[length:max(0.8125rem,11px)] max-desk:-mt-4">
            {preorderShipLine(preorder)}
          </p>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="flex items-center gap-3 rounded-full bg-onwei-blue px-5 py-3 font-grotesk text-[length:max(0.8125rem,11px)] text-onwei-beige"
          >
            <span
              aria-hidden
              className="flex size-5 shrink-0 items-center justify-center rounded-full bg-onwei-green font-bold text-onwei-blue"
            >
              !
            </span>
            {error}
          </p>
        ) : null}

        <>
          {/* One box (owner, 2026-12-24): contact, then the address. */}
          <Card className="flex flex-col gap-1">
            <p className="font-grotesk text-[length:max(0.6875rem,10px)] uppercase tracking-[0.06em]">
              Contact &amp; details
            </p>
            {editingEmail ? (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkout-email"
                  className="font-grotesk text-[length:max(0.75rem,11px)]"
                >
                  Email for your order details
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-full border border-onwei-blue bg-onwei-white px-4 font-grotesk text-[length:max(0.9375rem,16px)] text-onwei-blue placeholder:text-onwei-blue/50"
                />
                {email && !emailOk ? (
                  <p className="font-grotesk text-[length:max(0.75rem,11px)] text-[#b91c1c]">
                    That email doesn&apos;t look right.
                  </p>
                ) : emailMissing && !email.trim() ? (
                  <p
                    role="alert"
                    className="font-grotesk text-[length:max(0.75rem,11px)] text-[#b91c1c]"
                  >
                    Enter your email.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="flex items-center gap-3 font-grotesk text-[length:max(0.875rem,12px)]">
                <span className="min-w-0 break-all">{email}</span>
                <button
                  type="button"
                  onClick={() => setEditingEmail(true)}
                  className="shrink-0 text-[length:max(0.75rem,11px)] underline underline-offset-2"
                >
                  Edit
                </button>
              </p>
            )}
            <p className="font-grotesk text-[length:max(0.75rem,11px)]">
              {account?.phone ? `Signed in as ${account.phone} · ` : ""}
              <button
                type="button"
                onClick={async () => {
                  await fetch("/api/auth/logout", { method: "POST" }).catch(
                    () => null,
                  );
                  await Promise.all([refresh(), refreshSession()]);
                  router.refresh();
                }}
                className="underline underline-offset-2"
              >
                {account?.phone ? "Sign out" : "Not you? Sign out"}
              </button>
            </p>
            <div className="mt-3 flex flex-col gap-4 border-t border-onwei-blue/20 pt-4">
              {addresses.length > 0 && !adding ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="sr-only">Choose an address</legend>
                  {addresses.map((a) => (
                    <label
                      key={a.id}
                      className={`flex cursor-pointer gap-3 rounded-[1rem] border p-4 ${a.id === addressId ? "border-onwei-blue bg-onwei-green/40" : "border-onwei-blue/30"}`}
                    >
                      <input
                        type="radio"
                        name="address"
                        checked={a.id === addressId}
                        onChange={() => setAddressId(a.id)}
                        className="mt-1 accent-onwei-blue"
                      />
                      <span className="font-grotesk text-[length:max(0.8125rem,11px)] leading-[1.5]">
                        <span className="font-bold">{a.fullName}</span>
                        <br />
                        {a.line1}
                        {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state}{" "}
                        {a.postalCode}
                        <br />
                        {a.phone}
                      </span>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.preventDefault();
                          setEditingId(a.id);
                          setAdding(true);
                        }}
                        className="ml-auto shrink-0 self-start font-grotesk text-[length:max(0.75rem,11px)] underline underline-offset-2"
                      >
                        Edit
                      </button>
                    </label>
                  ))}
                </fieldset>
              ) : null}
              {adding ? (
                <AddressForm
                  states={states}
                  address={
                    editingId
                      ? addresses.find((a) => a.id === editingId)
                      : undefined
                  }
                  prefill={editingId ? undefined : cardPrefill}
                  note={
                    !editingId && cardPrefill
                      ? "Filled from your Insider card. Check and save."
                      : undefined
                  }
                  defaultName={account?.name}
                  defaultPhone={account?.phone ?? account?.contactPhone}
                  submitLabel="Save changes"
                  hideSubmit={!editingId}
                  saveRef={saveAddressRef}
                  onCancel={
                    addresses.length
                      ? () => {
                          setAdding(false);
                          setEditingId(null);
                        }
                      : undefined
                  }
                  onSaved={(saved) => {
                    setAddresses((list) => [
                      saved,
                      ...list.filter((a) => a.id !== saved.id),
                    ]);
                    setAddressId(saved.id);
                    setAdding(false);
                    setEditingId(null);
                  }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setAdding(true);
                  }}
                  className="w-fit font-grotesk text-[length:max(0.8125rem,11px)] underline underline-offset-2"
                >
                  + Add a new address
                </button>
              )}
            </div>
          </Card>

          {/* Only a signed-in Insider whose discount isn't used (switched
              off, or a code gave more); applied shows in the summary. */}
          {insiderApplied(view) ? null : <InsiderBox />}

          {/* Phones: the pinned panel keeps only the buttons; the terms sit
              here at the end. The buttons' notes aren't repeated (owner,
              2026-12-24): each button carries its amount. */}
          <div className="flex flex-col gap-1 font-grotesk text-[length:max(0.6875rem,10px)] desk:hidden">
            <p>
              By placing your order you agree to our{" "}
              <Link href="/terms" className="underline">
                Terms
              </Link>
              . Prices include GST.
            </p>
          </div>
        </>
      </div>

      {/* Computers: the summary and Pay sit in the right column. Phones:
          both are pinned to the bottom like the bag, the summary folded
          under a round tab until opened (owner, 2026-12-11). */}
      <div className="relative flex flex-col desk:sticky desk:top-6 desk:self-start max-desk:fixed max-desk:inset-x-0 max-desk:bottom-0 max-desk:z-30 max-desk:border-t max-desk:border-onwei-blue max-desk:bg-onwei-green max-desk:px-4 max-desk:pt-4 max-desk:pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <EdgeTab
          pointing={summaryOpen ? "down" : "up"}
          label={summaryOpen ? "Hide order summary" : "Show order summary"}
          aria-expanded={summaryOpen}
          onActivate={() => setSummaryOpen((open) => !open)}
          className="absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1/2 desk:hidden"
        />
        <div
          className={
            summaryOpen
              ? "max-desk:max-h-[55dvh] max-desk:overflow-y-auto"
              : "max-desk:hidden"
          }
        >
          {view ? (
            <Summary view={view} ways={ways} />
          ) : (
            <Card>
              <p className="font-grotesk">Loading your bag...</p>
            </Card>
          )}
        </div>
        {/* Pay sits right under the order summary on computers (owner,
            2026-12-10) and in a bar pinned to the bottom on phones, so it is
            always in reach (owner, 2026-12-11). */}
        <div className="mt-4 flex flex-col gap-3 max-desk:gap-2">
          <PayWays
            ways={ways}
            primary={initialMethod}
            working={placing}
            disabled={checkingPin || !view?.canCheckout}
            onPay={place}
            compactOnPhone
            sideBySide
          />
          <p className="font-grotesk text-[length:max(0.6875rem,10px)] max-desk:hidden">
            By placing your order you agree to our{" "}
            <Link href="/terms" className="underline">
              Terms
            </Link>
            . Prices include GST.
          </p>
        </div>
      </div>
    </div>
  );
}
