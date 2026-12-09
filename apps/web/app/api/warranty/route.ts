import {
  checkWarrantyRateLimit,
  getClientIp,
  getSiteSetting,
  parseJsonBody,
  saveWarrantyClaim,
  validateWarrantyInput,
} from "@onwei/core";
import {
  ResendEmailSender,
  createEmailSender,
  renderWarrantyClaimAlertEmail,
  renderComplaintAckEmail,
  sendEmailSafely,
} from "@onwei/emails";
import { NextResponse, after } from "next/server";
import { z } from "zod";
import { invalidInput } from "../_lib/invalidInput";
import { HONEYPOT_FIELD, isHoneypotHit } from "../../../lib/honeypot";

// Shape only; the plain-language checks live in validateWarrantyInput.
const bodySchema = z.object({
  fullName: z.string().default(""),
  email: z.string().default(""),
  phone: z.string().default(""),
  productId: z.string().default(""),
  orderNumber: z.string().default(""),
  issue: z.string().default(""),
  mediaUrls: z.array(z.string()).max(10).default([]),
  [HONEYPOT_FIELD]: z.string().optional(),
});

/** Warranty claim from the form on /warranty (owner, 2026-12-10). */
export async function POST(request: Request) {
  const { allowed } = await checkWarrantyRateLimit(
    getClientIp(request) ?? "unknown",
  );
  if (!allowed)
    return NextResponse.json(
      { ok: false, reason: "RATE_LIMITED" },
      { status: 429 },
    );

  const parsed = await parseJsonBody(request, bodySchema);
  if (!parsed.ok) return invalidInput();
  if (isHoneypotHit(parsed.data[HONEYPOT_FIELD], "warranty"))
    return NextResponse.json({ ok: true });

  const checked = validateWarrantyInput(parsed.data);
  if (!checked.ok)
    return NextResponse.json(
      { ok: false, reason: "INVALID", errors: checked.errors },
      { status: 400 },
    );

  const saved = await saveWarrantyClaim(checked.value);
  if (!saved)
    return NextResponse.json(
      {
        ok: false,
        reason: "INVALID",
        errors: { productId: "Pick the product from the list." },
      },
      { status: 400 },
    );

  // The saved claim is the record; the alert never fails the request.
  after(async () => {
    const { contactEmail } = await getSiteSetting();
    const apiKeyForAck = process.env.RESEND_API_KEY;
    // Acknowledge straight away (E-Commerce Rules: within 48 hours); replies
    // go to the support email.
    await sendEmailSafely(
      checked.value.email,
      renderComplaintAckEmail({
        name: checked.value.fullName,
        kind: "warranty",
        productName: saved.productName,
      }),
      apiKeyForAck
        ? new ResendEmailSender(
            apiKeyForAck,
            process.env.EMAIL_FROM ?? "Onwei <hello@onwei.in>",
            contactEmail ?? undefined,
          )
        : createEmailSender(),
    );
    const to = contactEmail ?? process.env.ORDER_ALERT_EMAIL;
    if (!to) return;
    const apiKey = process.env.RESEND_API_KEY;
    const sender = apiKey
      ? new ResendEmailSender(
          apiKey,
          process.env.EMAIL_FROM ?? "Onwei <hello@onwei.in>",
          checked.value.email,
        )
      : createEmailSender();
    const adminUrl = `${process.env.ADMIN_APP_URL ?? "https://admin.onwei.in"}/warranty-claims`;
    await sendEmailSafely(
      to,
      renderWarrantyClaimAlertEmail({
        fullName: checked.value.fullName,
        productName: saved.productName,
        orderNumber: checked.value.orderNumber,
        mediaCount: checked.value.mediaUrls.length,
        adminUrl,
      }),
      sender,
    );
  });

  return NextResponse.json({ ok: true });
}
