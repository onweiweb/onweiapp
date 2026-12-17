import { getQuickCheckout } from "@onwei/core";
import { NextResponse } from "next/server";
import { customerIdFrom } from "../../_lib/requestAuth";

export const dynamic = "force-dynamic";

// Paying straight from the bag (owner, 2026-12-16): the address the order
// would go to and the order email. Without both, the bag sends the shopper
// to checkout instead. Shown in full so the shopper knows where it goes
// (owner, 2026-12-17); only to the signed-in shopper's own browser.
export async function GET(request: Request) {
  const customerId = await customerIdFrom(request);
  if (!customerId)
    return NextResponse.json(
      { ok: false, reason: "NOT_SIGNED_IN" },
      { status: 401 },
    );
  const quick = await getQuickCheckout(customerId);
  if (!quick)
    return NextResponse.json(
      { ok: false, reason: "NOT_SIGNED_IN" },
      { status: 401 },
    );
  return NextResponse.json({
    ok: true,
    address: quick.address
      ? {
          id: quick.address.id,
          fullName: quick.address.fullName,
          phone: quick.address.phone,
          line1: quick.address.line1,
          line2: quick.address.line2,
          city: quick.address.city,
          state: quick.address.state,
          postalCode: quick.address.postalCode,
        }
      : null,
    email: quick.email,
    name: quick.name,
    phone: quick.phone,
  });
}
