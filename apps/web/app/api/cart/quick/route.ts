import {
  getCartView,
  metaAddToCartData,
  parseJsonBody,
  quickAddProduct,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { invalidInput } from "../../_lib/invalidInput";
import { cartOwnerFrom, setGuestCookie } from "../../_lib/requestAuth";
import { metaEventIdField, sendMetaFromRequest } from "../../_lib/metaServer";

const bodySchema = z.object({
  productId: z.string().min(1).max(64),
  // Same id as the browser's "added to cart" pixel event.
  metaEventId: metaEventIdField,
});

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, bodySchema);
  if (!parsed.ok) return invalidInput();
  const { owner, newGuestToken } = await cartOwnerFrom(request, {
    createGuest: true,
  });
  const result = await quickAddProduct(owner, parsed.data.productId);
  if (!result.ok) {
    if (result.reason === "NEEDS_CHOICE") {
      return NextResponse.json({
        ok: false,
        reason: result.reason,
        choice: {
          slug: result.slug,
          name: result.name,
          variants: result.variants,
        },
      });
    }
    return NextResponse.json(
      { ok: false, reason: result.reason },
      { status: 400 },
    );
  }
  const cart = await getCartView(owner);
  if (result.variantId)
    sendMetaFromRequest(request, {
      eventName: "AddToCart",
      eventId: parsed.data.metaEventId,
      customerId: owner.customerId,
      customData: metaAddToCartData(cart.lines, result.variantId, 1),
    });
  const response = NextResponse.json({
    ok: true,
    // Which option went in, so the browser's pixel event matches.
    variantId: result.variantId ?? null,
    cart,
  });
  if (newGuestToken) setGuestCookie(response, newGuestToken);
  return response;
}
