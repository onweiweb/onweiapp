import {
  getClientIp,
  metaAdsFromRequest,
  parseJsonBody,
  placeOrder,
  recordWhatsAppMarketingConsent,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { invalidInput } from "../../_lib/invalidInput";
import { customerIdFrom, razorpayConfig } from "../../_lib/requestAuth";
import { afterOrderConfirmed } from "../../_lib/orderEmails";
import { metaEventIdField, sendMetaFromRequest } from "../../_lib/metaServer";

// "Pay" / "Place order". The server prices the cart again; if the total
// isn't what the customer saw, nothing is created and the new total comes
// back (PRICE_CHANGED), so nobody is ever charged a surprise amount.

const bodySchema = z.object({
  addressId: z.string().min(1).max(64),
  paymentMethod: z.enum(["RAZORPAY", "COD", "PART_COD"]),
  expectedTotal: z.number().int().nonnegative(),
  email: z.string().trim().max(200).optional(),
  // "Send me offers and news on WhatsApp", optional and unticked by default.
  whatsAppOffers: z.boolean().optional(),
  // Where the shopper came from on this visit (sales by source).
  source: z
    .object({
      utmSource: z.string().max(200).nullish(),
      utmMedium: z.string().max(200).nullish(),
      utmCampaign: z.string().max(200).nullish(),
      utmContent: z.string().max(200).nullish(),
      referrerHost: z.string().max(200).nullish(),
      landingPage: z.string().max(500).nullish(),
    })
    .optional(),
  // Same id as the browser's "add payment info" pixel event.
  metaEventId: metaEventIdField,
});

export const maxDuration = 30;

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, bodySchema);
  if (!parsed.ok) return invalidInput();
  const customerId = await customerIdFrom(request);
  if (!customerId) {
    return NextResponse.json(
      { ok: false, reason: "NOT_SIGNED_IN" },
      { status: 401 },
    );
  }
  const { whatsAppOffers, metaEventId, ...order } = parsed.data;
  const result = await placeOrder({
    customerId,
    ...order,
    // Null when the shopper declined ad cookies: Meta then hears nothing.
    metaAds: metaAdsFromRequest(request, getClientIp(request)),
    razorpay: razorpayConfig(),
  });
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, reason: result.reason, cart: result.view ?? null },
      { status: result.reason === "PAYMENT_UNAVAILABLE" ? 503 : 409 },
    );
  }
  if (whatsAppOffers) {
    await recordWhatsAppMarketingConsent(customerId, getClientIp(request));
  }
  sendMetaFromRequest(request, {
    eventName: "AddPaymentInfo",
    eventId: metaEventId,
    customerId,
    customData: {
      currency: "INR",
      value: result.total / 100,
      payment_method:
        result.paymentMethod === "COD"
          ? "cod"
          : result.paymentMethod === "PART_COD"
            ? "part_cod"
            : "online",
    },
  });
  if (result.paymentMethod === "COD") afterOrderConfirmed(result.orderId);
  return NextResponse.json(result);
}
