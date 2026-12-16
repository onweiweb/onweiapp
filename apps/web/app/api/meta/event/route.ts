import {
  checkMetaEventRateLimit,
  getCartView,
  getClientIp,
  metaCartData,
  metaProductView,
  parseJsonBody,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { invalidInput } from "../../_lib/invalidInput";
import { metaEventIdField, sendMetaFromRequest } from "../../_lib/metaServer";
import { cartOwnerFrom } from "../../_lib/requestAuth";

// Our server's copy of the ad events that have no request of their own:
// a product page view, opening checkout and a search. The browser sends the
// pixel event with the same id and Meta keeps one. Only these three names are
// accepted, and every number is worked out here (the product's price, the
// bag's total), never taken from the browser.

const bodySchema = z.discriminatedUnion("event", [
  z.object({
    event: z.literal("ViewContent"),
    eventId: metaEventIdField,
    productId: z.string().min(1).max(64),
  }),
  z.object({
    event: z.literal("InitiateCheckout"),
    eventId: metaEventIdField,
  }),
  z.object({
    event: z.literal("Search"),
    eventId: metaEventIdField,
    query: z.string().trim().min(1).max(100),
  }),
]);

export async function POST(request: Request) {
  const { allowed } = await checkMetaEventRateLimit(
    getClientIp(request) ?? "unknown",
  );
  if (!allowed)
    return NextResponse.json(
      { ok: false, reason: "RATE_LIMITED" },
      { status: 429 },
    );
  const parsed = await parseJsonBody(request, bodySchema);
  if (!parsed.ok || !parsed.data.eventId) return invalidInput();
  const body = parsed.data;
  const { owner } = await cartOwnerFrom(request);

  if (body.event === "ViewContent") {
    const customData = await metaProductView(body.productId);
    if (!customData)
      return NextResponse.json(
        { ok: false, reason: "NOT_FOUND" },
        { status: 404 },
      );
    sendMetaFromRequest(request, {
      eventName: "ViewContent",
      eventId: body.eventId,
      customerId: owner.customerId,
      customData,
    });
  } else if (body.event === "InitiateCheckout") {
    if (!owner.customerId && !owner.guestToken)
      return NextResponse.json(
        { ok: false, reason: "EMPTY_CART" },
        { status: 400 },
      );
    const cart = await getCartView(owner);
    if (cart.lines.length === 0)
      return NextResponse.json(
        { ok: false, reason: "EMPTY_CART" },
        { status: 400 },
      );
    sendMetaFromRequest(request, {
      eventName: "InitiateCheckout",
      eventId: body.eventId,
      customerId: owner.customerId,
      customData: metaCartData(cart.lines, cart.pricing.total),
    });
  } else {
    sendMetaFromRequest(request, {
      eventName: "Search",
      eventId: body.eventId,
      customerId: owner.customerId,
      customData: { search_string: body.query },
    });
  }
  return NextResponse.json({ ok: true });
}
