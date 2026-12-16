import { sendCheckoutReminder } from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";

// "Remind on WhatsApp" on an unpaid checkout (owner, 2026-12-16): sends the
// Finish your order template. Reasons it can't go, in plain words.
const REASONS: Record<string, string> = {
  NOT_FOUND: "That order isn't there any more.",
  NOT_UNPAID: "Only unpaid online checkouts get a reminder.",
  NO_PHONE: "There's no phone number on this order.",
  NO_CONSENT:
    "This shopper hasn't agreed to WhatsApp offers (not an Insider and didn't tick the box at checkout), so a reminder can't be sent.",
  ALREADY_SENT:
    "This shopper got a reminder in the last 24 hours. Try again tomorrow.",
  TEMPLATE_OFF:
    "The Finish your order message is off. Pick its template and switch it on in WhatsApp, Automatic messages.",
  OPTED_OUT: "This shopper replied STOP, so they get no WhatsApp offers.",
  FAILED: "WhatsApp didn't take it. Try again in a few minutes.",
};

export const POST = defineAdminRoute<never, { id: string }>(
  { permission: "order:updateStatus" },
  async ({ staff, params }) => {
    const result = await sendCheckoutReminder(params.id, staff.staffUserId);
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: REASONS[result.reason] ?? REASONS.FAILED },
        { status: 400 },
      );
    return NextResponse.json({ ok: true });
  },
);
