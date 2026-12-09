import {
  checkWaitlistRateLimit,
  getSiteSetting,
  getClientIp,
  readGeoHeaders,
  sanitizeAttribution,
  insiderMessageValues,
  sendWhatsApp,
  getCurrentConsentVersion,
  parseJsonBody,
  subscribeToWaitlist,
  sendMetaLead,
  metaRequestContext,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { invalidInput } from "../_lib/invalidInput";
import {
  runInBackground,
  sendWelcomeEmailInBackground,
} from "../_lib/sendWelcomeEmail";
import { renderWaitlistWelcomeEmail } from "@onwei/emails";
import { HONEYPOT_FIELD, isHoneypotHit } from "../../../lib/honeypot";

// Shape only. Whether a name/email/phone is acceptable is decided by
// subscribeToWaitlist, which answers with the INVALID_* reasons the form
// already maps to copy.
// Which checkbox wording the person agreed to, stored as the consentVersion
// prefix. Both name email and WhatsApp; the /insiders page drops "about the
// launch" (see WaitlistForm).
const CONSENT_WORDING = {
  coming_soon_page: "waitlist-v2",
  insiders_page: "insiders-v1",
} as const;

const bodySchema = z.object({
  fullName: z.string().default(""),
  email: z.string().default(""),
  phone: z.string().default(""),
  movementFlex: z.number().optional(),
  // Honeypot, a real visitor never fills this hidden field. Present and
  // non-empty means a bot; pretend success without creating a row.
  [HONEYPOT_FIELD]: z.string().optional(),
  // Which page the form was on: the waitlist page before launch, /insiders after.
  source: z.enum(["coming_soon_page", "insiders_page"]).optional(),
  // Ticked consent checkbox. Required, enforced below.
  consent: z.boolean().optional(),
  // Where they came from (UTM values, referrer). Untrusted, cleaned below.
  attribution: z.unknown().optional(),
  // Shared with the browser pixel so Meta counts the signup once.
  eventId: z.string().max(64).optional(),
});

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, bodySchema);
  if (!parsed.ok) return invalidInput();
  const body = parsed.data;

  if (isHoneypotHit(body[HONEYPOT_FIELD], "waitlist")) {
    return NextResponse.json({ ok: true, alreadyJoined: false });
  }

  if (body.consent !== true) {
    return NextResponse.json(
      { ok: false, reason: "CONSENT_REQUIRED" },
      { status: 400 },
    );
  }

  const ip = getClientIp(request) ?? undefined;
  const { allowed } = await checkWaitlistRateLimit(ip ?? "unknown");
  if (!allowed) {
    return NextResponse.json(
      { ok: false, reason: "RATE_LIMITED" },
      { status: 429 },
    );
  }

  const result = await subscribeToWaitlist({
    fullName: body.fullName,
    email: body.email,
    phone: body.phone,
    movementFlex: body.movementFlex,
    source: body.source ?? "coming_soon_page",
    consentVersion: `${CONSENT_WORDING[body.source ?? "coming_soon_page"]}:${await getCurrentConsentVersion(["privacy"])}`,
    ipAddress: ip,
    attribution: sanitizeAttribution(body.attribution),
    geo: readGeoHeaders(request.headers),
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, reason: result.reason },
      { status: 400 },
    );
  }

  if (!result.alreadyJoined) {
    const { entryId, fullName, email, phone, insiderCode } = result;
    if (body.eventId) {
      const eventId = body.eventId;
      runInBackground(() =>
        sendMetaLead({
          eventId,
          email,
          phone,
          ip,
          contentName: body.source ?? "coming_soon_page",
          ...metaRequestContext(request),
        }),
      );
    }
    // The welcome email, plus the "you're on the waitlist" WhatsApp when its
    // template is on in admin. The Insider code email is sent from admin.
    runInBackground(() =>
      sendWhatsApp({
        purpose: "WAITLIST_JOINED",
        phone,
        values: insiderMessageValues({
          id: entryId,
          fullName,
          email,
          insiderCode,
        }),
        waitlistEntryId: entryId,
      }),
    );
    sendWelcomeEmailInBackground(email, async () => {
      const settings = await getSiteSetting().catch(() => null);
      return renderWaitlistWelcomeEmail({
        fullName,
        siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
        instagramUrl: settings?.instagramUrl ?? null,
      });
    });
  }

  return NextResponse.json({ ok: true, alreadyJoined: result.alreadyJoined });
}
