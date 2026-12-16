import {
  checkNewsletterRateLimit,
  getClientIp,
  getCurrentConsentVersion,
  isValidEmail,
  parseJsonBody,
  subscribeToNewsletter,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { invalidInput } from "../../_lib/invalidInput";
import { metaEventIdField, sendMetaFromRequest } from "../../_lib/metaServer";
import { customerIdFrom } from "../../_lib/requestAuth";

const bodySchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine(isValidEmail, { error: "INVALID_EMAIL" }),
  consent: z.boolean().optional(),
  // Same id as the browser's "Lead" pixel event.
  metaEventId: metaEventIdField,
});

export async function POST(request: Request) {
  const { allowed } = await checkNewsletterRateLimit(
    getClientIp(request) ?? "unknown",
  );
  if (!allowed) {
    return NextResponse.json(
      { ok: false, reason: "RATE_LIMITED" },
      { status: 429 },
    );
  }

  const parsed = await parseJsonBody(request, bodySchema);
  if (!parsed.ok) {
    return parsed.kind === "INVALID"
      ? NextResponse.json(
          { ok: false, reason: "INVALID_EMAIL" },
          { status: 400 },
        )
      : invalidInput();
  }

  if (parsed.data.consent !== true) {
    return NextResponse.json(
      { ok: false, reason: "CONSENT_REQUIRED" },
      { status: 400 },
    );
  }

  const result = await subscribeToNewsletter(
    parsed.data.email,
    "homepage_footer",
    {
      version: await getCurrentConsentVersion(["privacy"]),
      ipAddress: getClientIp(request) ?? undefined,
    },
  );
  if (!result.alreadySubscribed)
    sendMetaFromRequest(request, {
      eventName: "Lead",
      eventId: parsed.data.metaEventId,
      customerId: await customerIdFrom(request),
      user: { email: parsed.data.email },
      customData: { content_name: "newsletter" },
    });
  return NextResponse.json({
    ok: true,
    alreadySubscribed: result.alreadySubscribed,
  });
}
