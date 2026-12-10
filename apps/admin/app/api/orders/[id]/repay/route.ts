import { requestRepayment, RepaymentError } from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { razorpayConfig } from "../../../_lib/razorpay";

// "Ask to pay again" (owner, 2026-12-10): a Razorpay payment link for what's
// owed, sent by Razorpay to the customer's phone and email.
export const POST = defineAdminRoute<never, { id: string }>(
  { permission: "order:refund" },
  async ({ staff, params }) => {
    try {
      const result = await requestRepayment(
        params.id,
        { staffUserId: staff.staffUserId },
        razorpayConfig(),
      );
      return NextResponse.json({ ok: true, ...result });
    } catch (error) {
      if (error instanceof RepaymentError)
        return NextResponse.json(
          { ok: false, error: error.message },
          { status: 400 },
        );
      throw error;
    }
  },
);
