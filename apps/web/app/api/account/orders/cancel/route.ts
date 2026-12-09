import {
  cancelOrderByCustomer,
  OrderActionError,
  parseJsonBody,
} from "@onwei/core";
import {
  renderCustomerCancelledAlertEmail,
  sendEmailSafely,
} from "@onwei/emails";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { invalidInput } from "../../../_lib/invalidInput";
import { customerIdFrom, razorpayConfig } from "../../../_lib/requestAuth";

// A customer cancels their own order from My Account (owner, 2026-12-10):
// any time before it ships, with an automatic full refund of what was paid
// online. The checks and the refund are in core (cancelOrderByCustomer).

const bodySchema = z.object({
  orderNumber: z.string().trim().min(1).max(40),
  reason: z.string().max(300).optional(),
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
  try {
    const result = await cancelOrderByCustomer(
      customerId,
      parsed.data.orderNumber,
      parsed.data.reason ?? "",
      razorpayConfig(),
    );
    const alertTo = process.env.ORDER_ALERT_EMAIL;
    if (alertTo) {
      after(() =>
        sendEmailSafely(
          alertTo,
          renderCustomerCancelledAlertEmail({
            orderNumber: parsed.data.orderNumber,
            total: result.refundAmount,
            reason: parsed.data.reason?.trim() || null,
            refunded: result.refunded,
            refundProblem: result.refundProblem ?? null,
            adminUrl: `${process.env.ADMIN_APP_URL ?? "https://admin.onwei.in"}/orders/${result.orderId}`,
            siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
          }),
        ),
      );
    }
    return NextResponse.json({
      ok: true,
      refunded: result.refunded,
      refundAmount: result.refundAmount,
    });
  } catch (error) {
    if (error instanceof OrderActionError) {
      return NextResponse.json(
        { ok: false, reason: "CANT_CANCEL", message: error.message },
        { status: 409 },
      );
    }
    console.error("[account] cancel failed", error);
    return NextResponse.json({ ok: false, reason: "NETWORK" }, { status: 500 });
  }
}
