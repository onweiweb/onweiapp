import {
  checkOtpRateLimit,
  getClientIp,
  getSiteSetting,
  isValidEmail,
  parseJsonBody,
  requestOtpChallenge,
  validatePhone,
} from "@onwei/core";
import { createEmailSender, renderOtpEmail } from "@onwei/emails";
import { NextResponse } from "next/server";
import { z } from "zod";
import { invalidInput } from "../../../_lib/invalidInput";
import {
  deliverPhoneCode,
  planPhoneCode,
  type PhoneCodePlan,
} from "../../../_lib/phoneCodeDelivery";
import { customerIdFrom } from "../../../_lib/requestAuth";

// Adding a missing email or phone to an account: a code to the new contact
// first, so only contacts the customer really owns get linked.

const bodySchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  channel: z.enum(["EMAIL", "SMS", "WHATSAPP"]),
});

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, bodySchema);
  if (!parsed.ok) return invalidInput();
  const customerId = await customerIdFrom(request);
  if (!customerId)
    return NextResponse.json(
      { ok: false, reason: "NOT_SIGNED_IN" },
      { status: 401 },
    );
  const { channel } = parsed.data;
  const setting = await getSiteSetting();
  let identifier = parsed.data.identifier;
  let fixedCode: string | undefined;
  let plan: Extract<PhoneCodePlan, { ok: true }> | null = null;
  if (channel === "EMAIL") {
    if (!setting.signInEmail)
      return NextResponse.json(
        { ok: false, reason: "EMAIL_OFF" },
        { status: 400 },
      );
    identifier = identifier.toLowerCase();
    if (!isValidEmail(identifier))
      return NextResponse.json(
        { ok: false, reason: "INVALID_EMAIL" },
        { status: 400 },
      );
  } else {
    const phone = validatePhone(identifier, {
      allowInternational: setting.allowInternationalPhone,
    });
    if (!phone.valid || !phone.e164)
      return NextResponse.json(
        { ok: false, reason: "INVALID_PHONE" },
        { status: 400 },
      );
    identifier = phone.e164;
    const planned = await planPhoneCode(channel, setting);
    if (!planned.ok)
      return NextResponse.json(
        { ok: false, reason: planned.reason },
        { status: 400 },
      );
    plan = planned;
    fixedCode = planned.fixedCode;
  }
  const ip = getClientIp(request);
  if (!(await checkOtpRateLimit(identifier, ip)).allowed) {
    return NextResponse.json(
      { ok: false, reason: "RATE_LIMITED" },
      { status: 429 },
    );
  }
  const secret = process.env.OTP_HASH_SECRET;
  if (!secret) throw new Error("OTP_HASH_SECRET is not set");
  const { code } = await requestOtpChallenge(
    { identifier, channel, purpose: "SIGNUP", requestIp: ip ?? undefined },
    secret,
    fixedCode,
  );
  if (channel === "EMAIL") {
    try {
      await createEmailSender().send(identifier, renderOtpEmail(code));
    } catch (error) {
      console.error("[account] email code failed", error);
      return NextResponse.json(
        { ok: false, reason: "SEND_FAILED" },
        { status: 502 },
      );
    }
  }
  let sentVia: string = channel;
  if (plan) {
    const sent = await deliverPhoneCode(plan, identifier, code, customerId);
    if (!sent.ok)
      return NextResponse.json(
        { ok: false, reason: sent.reason },
        { status: 502 },
      );
    sentVia = sent.sentVia;
  }
  return NextResponse.json({
    ok: true,
    identifier,
    sentVia,
    resendAfterSeconds: 30,
  });
}
