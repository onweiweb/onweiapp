import {
  checkReviewRateLimit,
  getClientIp,
  getCurrentConsentVersion,
  parseJsonBody,
  submitOrderReview,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { invalidInput } from "../../_lib/invalidInput";
import { reviewLinkSecret } from "../../../../lib/reviewLinkSecret";

// A review from the "how's it going?" email link (owner, 2026-12-10). The
// signed link says which order and product; checks are in core.
const bodySchema = z.object({
  token: z.string().min(10).max(400),
  rating: z.number().int(),
  title: z.string().max(200).optional(),
  body: z.string().max(3000),
  name: z.string().max(100),
});

export async function POST(request: Request) {
  const parsed = await parseJsonBody(request, bodySchema);
  if (!parsed.ok) return invalidInput();
  const ip = getClientIp(request) ?? "unknown";
  const { allowed } = await checkReviewRateLimit(ip);
  if (!allowed)
    return NextResponse.json(
      { ok: false, reason: "RATE_LIMITED" },
      { status: 429 },
    );
  const secret = reviewLinkSecret();
  if (!secret)
    return NextResponse.json(
      { ok: false, reason: "BAD_LINK" },
      { status: 400 },
    );
  const result = await submitOrderReview(parsed.data, secret, {
    version: await getCurrentConsentVersion(["privacy"]),
    ipAddress: ip,
  });
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
