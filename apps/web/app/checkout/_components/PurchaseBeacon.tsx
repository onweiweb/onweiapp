"use client";

import { useEffect } from "react";
import { track } from "../../../lib/analytics/track";
import { metaTrack } from "../../../lib/analytics/metaPixel";
import { adsAllowed } from "../../../lib/analytics/consent";

// On the order page once the order is confirmed: tells PostHog (the "Paid"
// funnel step) and Meta's pixel (Purchase), once per order on this device.
// The page shows it only for a sale of the last hour (isFreshPurchase), so
// reopening the page later never counts as another sale. Our server sends
// Meta the same Purchase with the same id, and Meta keeps one.
export function PurchaseBeacon({
  orderNumber,
  eventId,
  total,
  paymentMethod,
  metaParams,
}: {
  orderNumber: string;
  eventId: string;
  /** Paise. */
  total: number;
  paymentMethod: "RAZORPAY" | "COD" | "PART_COD";
  /** What Meta hears: value, products, order kind (same as our server). */
  metaParams: Record<string, unknown>;
}) {
  useEffect(() => {
    const key = `onwei-purchase-${orderNumber}`;
    try {
      if (localStorage.getItem(key)) return;
    } catch {
      // Storage blocked: send it anyway.
    }
    const id = window.setTimeout(() => {
      track("purchase_completed", {
        order_number: orderNumber,
        payment_method: paymentMethod,
        total,
      });
      if (adsAllowed()) metaTrack("Purchase", metaParams, eventId);
      try {
        localStorage.setItem(key, "1");
      } catch {
        // Nothing to remember.
      }
    }, 600);
    return () => window.clearTimeout(id);
  }, [orderNumber, eventId, total, paymentMethod, metaParams]);
  return null;
}
