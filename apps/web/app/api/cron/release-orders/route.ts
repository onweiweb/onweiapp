import { releaseExpiredOrdersDetailed } from "@onwei/core";
import { afterOrderConfirmed } from "../../_lib/orderEmails";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

// Vercel Cron (vercel.json) calls this with "Authorization: Bearer
// CRON_SECRET". Checkout also releases expired holds on every order, so that
// part is only a safety net for quiet periods.
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  const given = Buffer.from(header);
  if (
    !secret ||
    expected.length !== given.length ||
    !timingSafeEqual(expected, given)
  ) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  // Asks Razorpay about each expired order first; ones found paid are
  // confirmed (and get their email and courier booking) instead of cancelled.
  const { released, confirmed } = await releaseExpiredOrdersDetailed();
  for (const orderId of confirmed) afterOrderConfirmed(orderId);
  return NextResponse.json({ ok: true, released, confirmed: confirmed.length });
}
