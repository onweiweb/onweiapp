"use client";

import type { CartView } from "@onwei/core";
import type { PaymentChoice } from "@onwei/core/payment-choice";
import { metaCartData } from "@onwei/core/meta-shop";
import { track } from "../../../lib/analytics/track";
import { metaTrack, newMetaEventId } from "../../../lib/analytics/metaPixel";
import {
  getFirstTouch,
  getLandingPage,
} from "../../../lib/analytics/attribution";
import { failedPageUrl, goAfterRazorpay, openRazorpay } from "./razorpay";

export type PlaceResult =
  { ok: true } | { ok: false; reason: string; cart: CartView | null };

/**
 * Places the order and takes the payment: shared by checkout and paying
 * straight from the bag (owner, 2026-12-16), so both send the same events
 * and handle Razorpay the same way. Cash on delivery goes straight to the
 * success page; online and part payment open Razorpay. Returns only when
 * nothing was opened (a refusal, or Razorpay couldn't start).
 */
export async function placeAndPay(input: {
  view: CartView;
  addressId: string;
  email: string;
  method: PaymentChoice;
  whatsAppOffers?: boolean;
  prefill: {
    name?: string | null;
    email?: string | null;
    contact?: string | null;
  };
  /** Cash on delivery placed: the caller moves to the success page. */
  onPlacedCod: (orderNumber: string) => void;
}): Promise<PlaceResult> {
  const { view, method } = input;
  const preorder = view.preorder;
  // Shared with our server's "add payment info" copy.
  const metaEventId = newMetaEventId();
  const response = await fetch("/api/checkout/place", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      addressId: input.addressId,
      email: input.email,
      paymentMethod: method,
      expectedTotal: view.pricing.total,
      whatsAppOffers: input.whatsAppOffers ?? false,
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
  if (!data?.ok)
    return {
      ok: false,
      reason: data?.reason ?? "NETWORK",
      cart: data?.cart ?? null,
    };

  track("order_placed", { payment_method: method, total: data.total ?? 0 });
  // Meta: payment details given (online or cash). Our server sends the same
  // event with the same id.
  if (metaEventId)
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
  const orderNumber = data.orderNumber!;
  if (method === "COD" || !data.razorpay) {
    input.onPlacedCod(orderNumber);
    return { ok: true };
  }
  track("payment_opened", { total: data.total ?? 0 });
  const opened = await openRazorpay({
    keyId: data.razorpay.keyId,
    orderId: data.razorpay.orderId,
    amount: data.razorpay.amount,
    holdEndsAt: data.razorpay.holdEndsAt,
    orderNumber,
    // What Razorpay shows on the payment and in its dashboard (owner,
    // 2026-12-10): the email shown at checkout, not only a code-checked one.
    prefill: input.prefill,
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
      goAfterRazorpay(`/checkout/success?order=${orderNumber}`);
    },
    onFailure: (reason) => {
      track("payment_failed", { reason: reason.slice(0, 60) });
      goAfterRazorpay(failedPageUrl(orderNumber, reason));
    },
    onDismiss: () =>
      goAfterRazorpay(`/checkout/abandoned?order=${orderNumber}`),
  });
  if (!opened) return { ok: false, reason: "PAYMENT_UNAVAILABLE", cart: null };
  return { ok: true };
}
