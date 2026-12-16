"use client";

import { ConsentCheckbox } from "@/_components/ConsentCheckbox";
import type { AddressView, CartView } from "@onwei/core";
import type { PaymentChoice } from "@onwei/core/payment-choice";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AddressForm,
  type AddressPrefill,
} from "@/_components/commerce/AddressForm";
import { CodeBox } from "@/_components/commerce/CartDrawer";
import { SummaryThumb } from "@/_components/commerce/SummaryThumb";
import { EdgeTab } from "@/_components/EdgeTab";
import { InsiderBox } from "@/_components/commerce/InsiderBox";
import { useCart } from "@/_components/commerce/CartProvider";
import {
  failedPageUrl,
  goAfterRazorpay,
  openRazorpay,
} from "@/_components/commerce/razorpay";
import { SignInPanel } from "@/_components/commerce/SignInPanel";
import { InsidersOnlyPopup } from "@/_components/preorder/InsidersOnlyPopup";
import { track } from "../../../lib/analytics/track";
import { metaCartData } from "@onwei/core/meta-shop";
import {
  metaTrack,
  metaTrackWithServer,
  newMetaEventId,
} from "../../../lib/analytics/metaPixel";
import {
  getFirstTouch,
  getLandingPage,
} from "../../../lib/analytics/attribution";
import {
  CHECKOUT_ERRORS,
  deliveryLine,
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

const PRIMARY =
  "flex h-12 w-full items-center justify-center rounded-full bg-onwei-blue px-6 font-grotesk text-[length:max(0.875rem,12px)] uppercase tracking-[0.04em] text-onwei-beige disabled:opacity-60";

/** The Insider discount is on this order (the summary says so in small type). */
function insiderApplied(view: CartView | null): boolean {
  return Boolean(view?.insider && (view.insider.lap || view.insider.applied));
}

function Summary({ view, method }: { view: CartView; method: Method }) {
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
            <span className="font-grotesk text-[length:max(0.8125rem,11px)]">
              {rupees(line.subtotal)}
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
        {method !== "RAZORPAY" && p.codFee > 0 ? (
          <div className={row}>
            <dt>
              {method === "PART_COD"
                ? "Part payment fee"
                : "Cash on delivery fee"}
            </dt>
            <dd>{rupees(p.codFee)}</dd>
          </div>
        ) : null}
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
      {method === "PART_COD" && view.paymentMethod === "PART_COD" ? (
        <dl className="-mt-2 flex flex-col gap-1.5">
          <div className={`${row} font-bold`}>
            <dt>Pay now</dt>
            <dd>{rupees(view.payNow)}</dd>
          </div>
          <div className={row}>
            <dt>Pay on delivery</dt>
            <dd>{rupees(view.payOnDelivery)}</dd>
          </div>
        </dl>
      ) : null}
      {p.discountTotal + p.shippingSaved > 0 ? (
        <p className="rounded-[0.75rem] bg-onwei-green px-3 py-2 text-center font-grotesk text-[length:max(0.75rem,11px)]">
          You&apos;re saving {rupees(p.discountTotal + p.shippingSaved)} on this
          order.
        </p>
      ) : null}
      {/* When it arrives sits with the order, not the address (owner,
          2026-12-11). */}
      <p className="font-grotesk text-[length:max(0.75rem,11px)]">
        {deliveryLine(view.preorder ?? null)}
      </p>
    </Card>
  );
}

export function CheckoutFlow({
  signedIn,
  account,
  initialAddresses,
  cardPrefill = null,

  states,
  cod,
  partCod,
  preferCod = false,
}: {
  signedIn: boolean;
  account: CheckoutAccount | null;
  initialAddresses: AddressView[];
  /** Their Insider card address, when it couldn't be saved as is. */
  cardPrefill?: AddressPrefill | null;

  /** From the payment failed page: open on payment with cash on delivery. */
  preferCod?: boolean;
  states: readonly string[];
  /** Fees and limits for the cash options' help text. Paise. */
  cod: {
    fee: number;
    min: number | null;
    max: number | null;
  };
  partCod: { fee: number; advance: number };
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
  // Order email: shown filled in with Edit; a box when there's none
  // (owner, 2026-12-10).
  const [email, setEmail] = useState(account?.contactEmail ?? "");
  const [editingEmail, setEditingEmail] = useState(!account?.contactEmail);
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  // A cash option that's off or can't be used here is put back to online
  // once the bag says so (below).
  const [method, setMethod] = useState<Method>(preferCod ? "COD" : "RAZORPAY");
  const [view, setView] = useState<CartView | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [placing, setPlacing] = useState(false);
  // Optional and never ticked for them (DPDP): marketing on WhatsApp.
  const [offers, setOffers] = useState(false);
  // Phones: the order summary at the bottom starts folded.
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Cash on delivery off for the chosen PIN (iThink's couriers don't take it).
  const [codOffForPin, setCodOffForPin] = useState(false);
  const [checkingPin, setCheckingPin] = useState(false);

  // Reload when the bag changes (codes, quantities) or the method changes.
  useEffect(() => {
    let alive = true;
    fetch(`/api/cart?payment=${method}`)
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
        const next = data?.ok && !data.cart.empty ? data.cart : null;
        setView(next);
        setLoaded(true);
        // The chosen cash option isn't offered for this bag (switched off
        // for this kind of order, or outside the limits): back to online.
        const problem =
          method === "COD"
            ? next?.cash.cod
            : method === "PART_COD"
              ? next?.cash.partCod
              : null;
        if (problem) setMethod("RAZORPAY");
      });
    return () => {
      alive = false;
    };
  }, [method, providerCart, signedIn]);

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
            intro="We'll send a one-time code. Your bag stays as it is."
            onDone={async () => {
              await Promise.all([refresh(), refreshSession()]);
              router.refresh();
              // Signing in can change the bag (items saved on an earlier
              // visit merge in, the Insider discount applies), so show it
              // before carrying on.
              setOpen(true);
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
          It&apos;s Insider week: pre-orders are open to Onwei Insiders only.
          Apply to become an Insider, and once you&apos;re approved you can
          order at your Insider price. Everyone else can pre-order when the next
          lap opens.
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
          Checkout opens with the next pre-order lap or at launch.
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

  const address = addresses.find((a) => a.id === addressId) ?? null;
  const total = view?.pricing.total ?? 0;
  const preorder = view?.preorder ?? null;
  // Each cash option is switched on in admin for normal orders and
  // pre-orders separately (owner, 2026-12-16); the bag says which apply.
  const codShown = Boolean(view) && view!.cash.cod !== "OFF";
  const partShown = Boolean(view) && view!.cash.partCod !== "OFF";
  const cashBlocked = (
    name: string,
    problem: CartView["cash"]["cod"],
  ): string | null =>
    codOffForPin
      ? `${name} isn't available at this PIN code.`
      : problem === "ABOVE_MAX" && cod.max !== null
        ? `${name} is available for orders up to ${rupees(cod.max)}.`
        : problem === "BELOW_MIN" && cod.min !== null
          ? `${name} is available for orders from ${rupees(cod.min)}.`
          : problem === "ADVANCE_COVERS_TOTAL"
            ? "This order is small enough to pay online in one go."
            : problem
              ? `${name} isn't available for this order.`
              : null;
  const codBlocked = view
    ? cashBlocked("Cash on delivery", view.cash.cod)
    : null;
  const partBlocked = view
    ? cashBlocked("Part payment", view.cash.partCod)
    : null;
  // The other options' totals, worked out from this one (fees differ).
  const goodsTotal = total - (view?.pricing.codFee ?? 0);
  const partTotal = goodsTotal + partCod.fee;
  const partNow = Math.min(partCod.advance, partTotal);
  const partLater = partTotal - partNow;
  const payNow = view?.payNow ?? total;

  /**
   * Checks the PIN can be delivered to (and takes cash on delivery). False
   * stops the payment with a message. One-page checkout (owner, 2026-12-10).
   */
  async function checkPin(): Promise<boolean> {
    if (!address) return false;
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
    if (codOff && method !== "RAZORPAY") {
      setMethod("RAZORPAY");
      setError(CHECKOUT_ERRORS.COD_NOT_AVAILABLE_HERE!);
      return false;
    }
    return true;
  }

  async function place() {
    if (!view || !address) return;
    setError(null);
    if (!(await checkPin())) return;
    setPlacing(true);
    // Shared with our server's "add payment info" copy.
    const metaEventId = newMetaEventId();
    const response = await fetch("/api/checkout/place", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        addressId: address.id,
        email: email.trim(),
        paymentMethod: method,
        expectedTotal: view.pricing.total,
        whatsAppOffers: offers,
        // This visit's source, for sales by source in admin.
        source: { ...getFirstTouch(), landingPage: getLandingPage() },
        metaEventId,
      }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok: boolean;
      reason?: string;
      cart?: CartView | null;
      orderNumber?: string;
      total?: number;
      razorpay?: {
        keyId: string;
        orderId: string;
        amount: number;
        holdEndsAt?: string;
      };
    } | null;
    if (!data?.ok) {
      setPlacing(false);
      if (data?.cart) setView(data.cart);
      setError(
        CHECKOUT_ERRORS[data?.reason ?? "NETWORK"] ?? CHECKOUT_ERRORS.NETWORK!,
      );
      void refresh();
      return;
    }
    track("order_placed", {
      payment_method: method,
      total: data.total ?? 0,
    });
    // Meta: payment details given (online or cash on delivery). Our server
    // sends the same event with the same id.
    if (view && metaEventId)
      metaTrack(
        "AddPaymentInfo",
        {
          ...metaCartData(view.lines, data.total ?? view.pricing.total),
          payment_method:
            method === "COD"
              ? "cod"
              : method === "PART_COD"
                ? "part_cod"
                : "online",
        },
        metaEventId,
      );
    if (preorder)
      track("preorder_placed", {
        tier: preorder.tierLabel,
        total: data.total ?? 0,
      });
    if (method === "COD" || !data.razorpay) {
      void refresh();
      router.push(`/checkout/success?order=${data.orderNumber}`);
      return;
    }
    const orderNumber = data.orderNumber!;
    track("payment_opened", { total: data.total ?? 0 });
    const opened = await openRazorpay({
      keyId: data.razorpay.keyId,
      orderId: data.razorpay.orderId,
      amount: data.razorpay.amount,
      holdEndsAt: data.razorpay.holdEndsAt,
      orderNumber,
      // What Razorpay shows on the payment and in its dashboard (owner,
      // 2026-12-10): the email shown at checkout, not only a code-checked one.
      prefill: {
        name: address.fullName || account?.name,
        email: email.trim() || account?.contactEmail || account?.email,
        contact: address.phone || account?.phone || account?.contactPhone,
      },
      onSuccess: async (payment) => {
        // Razorpay said it was paid. If our check fails (network, a slow reply)
        // the order page shows "Confirming" and updates once Razorpay tells us
        // directly; never "payment failed" for money that was taken (audit
        // 2026-12-10).
        await fetch("/api/checkout/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payment),
        }).catch(() => null);
        void refresh();
        goAfterRazorpay(`/checkout/success?order=${orderNumber}`);
      },
      onFailure: (reason) => {
        track("payment_failed", { reason: reason.slice(0, 60) });
        goAfterRazorpay(failedPageUrl(orderNumber, reason));
      },
      onDismiss: () =>
        goAfterRazorpay(`/checkout/abandoned?order=${orderNumber}`),
    });
    if (!opened) {
      setPlacing(false);
      setError(CHECKOUT_ERRORS.PAYMENT_UNAVAILABLE!);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-8 max-desk:pb-36 desk:grid-cols-[1fr_27.5rem] desk:gap-14">
      <div className="flex flex-col gap-6">
        <CheckoutSteps current={1} />
        <h1 className="font-display text-[length:max(2.5rem,30px)] font-bold uppercase leading-[0.95]">
          {preorder ? "Pay for your pre-order" : "Checkout"}
        </h1>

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
          <Card className="flex flex-col gap-1">
            <p className="font-grotesk text-[length:max(0.6875rem,10px)] uppercase tracking-[0.06em]">
              Contact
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
            {account?.phone ? (
              <p className="font-grotesk text-[length:max(0.8125rem,11px)]">
                {account.phone}
              </p>
            ) : null}
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" }).catch(
                  () => null,
                );
                await Promise.all([refresh(), refreshSession()]);
                router.refresh();
              }}
              className="w-fit font-grotesk text-[length:max(0.75rem,11px)] underline underline-offset-2"
            >
              Not you? Sign out
            </button>
            {account?.whatsAppOffers ? null : (
              <div className="mt-2">
                <ConsentCheckbox
                  required={false}
                  checked={offers}
                  onChange={setOffers}
                >
                  Send me offers and news on WhatsApp. Reply STOP anytime to
                  stop.
                </ConsentCheckbox>
              </div>
            )}
          </Card>

          <Card className="flex flex-col gap-4">
            <p className="font-grotesk text-[length:max(0.6875rem,10px)] uppercase tracking-[0.06em]">
              Delivery address
            </p>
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
                    ? "Filled in from your Insider card address. Check it and save."
                    : undefined
                }
                defaultName={account?.name}
                defaultPhone={account?.phone ?? account?.contactPhone}
                submitLabel={editingId ? "Save changes" : "Use this address"}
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
          </Card>

          {/* Only online when no cash option is on for this kind of order. */}
          {!codShown && !partShown ? null : (
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">Payment method</legend>
              <label
                className={`flex cursor-pointer gap-3 rounded-[1.25rem] border bg-onwei-white p-5 ${method === "RAZORPAY" ? "border-onwei-blue ring-1 ring-onwei-blue" : "border-onwei-blue/30"}`}
              >
                <input
                  type="radio"
                  name="method"
                  checked={method === "RAZORPAY"}
                  onChange={() => setMethod("RAZORPAY")}
                  className="mt-1 accent-onwei-blue"
                />
                <span>
                  <span className="block font-display text-[length:max(1rem,13px)] font-bold">
                    Pay online
                  </span>
                  <span className="block font-grotesk text-[length:max(0.75rem,11px)]">
                    UPI, cards, net banking and wallets. Secured by Razorpay.
                  </span>
                </span>
              </label>
              {/* Part payment: a small advance now, the rest at the door
                  (owner, 2026-12-16). Switched on on the COD money page. */}
              {partShown ? (
                <label
                  className={`flex gap-3 rounded-[1.25rem] border bg-onwei-white p-5 ${partBlocked ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${method === "PART_COD" ? "border-onwei-blue ring-1 ring-onwei-blue" : "border-onwei-blue/30"}`}
                >
                  <input
                    type="radio"
                    name="method"
                    disabled={Boolean(partBlocked)}
                    checked={method === "PART_COD"}
                    onChange={() => setMethod("PART_COD")}
                    className="mt-1 accent-onwei-blue"
                  />
                  <span>
                    <span className="block font-display text-[length:max(1rem,13px)] font-bold">
                      Pay {rupees(partNow)} now, rest on delivery
                    </span>
                    <span className="block font-grotesk text-[length:max(0.75rem,11px)]">
                      {partBlocked ??
                        `Pay ${rupees(partLater)} in cash or UPI when it arrives.${partCod.fee > 0 ? ` Includes a ${rupees(partCod.fee)} fee.` : ""}`}
                    </span>
                  </span>
                </label>
              ) : null}
              {/* Switched off on the COD money page: online payment only. */}
              {codShown ? (
                <label
                  className={`flex gap-3 rounded-[1.25rem] border bg-onwei-white p-5 ${codBlocked ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${method === "COD" ? "border-onwei-blue ring-1 ring-onwei-blue" : "border-onwei-blue/30"}`}
                >
                  <input
                    type="radio"
                    name="method"
                    disabled={Boolean(codBlocked)}
                    checked={method === "COD"}
                    onChange={() => setMethod("COD")}
                    className="mt-1 accent-onwei-blue"
                  />
                  <span>
                    <span className="block font-display text-[length:max(1rem,13px)] font-bold">
                      Cash on delivery
                    </span>
                    <span className="block font-grotesk text-[length:max(0.75rem,11px)]">
                      {codBlocked ??
                        `Pay in cash or UPI when it arrives.${cod.fee > 0 ? ` Adds ${rupees(cod.fee)}.` : ""}`}
                    </span>
                  </span>
                </label>
              ) : null}
            </fieldset>
          )}

          {/* Only when there's something to do (sign in, switch it on, a
              clash with a code); an applied Insider ID shows in the summary. */}
          {insiderApplied(view) ? null : <InsiderBox />}
        </>
      </div>

      {/* Computers: the summary and Pay sit in the right column. Phones:
          both are pinned to the bottom like the bag, the summary folded
          under a round tab until opened (owner, 2026-12-11). */}
      <div className="relative flex flex-col desk:sticky desk:top-6 desk:self-start max-desk:fixed max-desk:inset-x-0 max-desk:bottom-0 max-desk:z-30 max-desk:border-t max-desk:border-onwei-blue max-desk:bg-onwei-green max-desk:px-4 max-desk:pt-5 max-desk:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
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
            <Summary view={view} method={method} />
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
          <button
            type="button"
            disabled={
              placing ||
              checkingPin ||
              adding ||
              !view?.canCheckout ||
              !address ||
              !emailOk
            }
            onClick={place}
            className={PRIMARY}
          >
            {checkingPin
              ? "Checking delivery..."
              : placing
                ? method === "COD"
                  ? "Placing your order..."
                  : "Opening payment..."
                : method === "COD"
                  ? `Place order (cash on delivery) - ${rupees(total)}`
                  : method === "PART_COD"
                    ? `Pay ${rupees(payNow)} and place order`
                    : `Pay ${rupees(total)}`}
          </button>
          <p className="font-grotesk text-[length:max(0.6875rem,10px)]">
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
