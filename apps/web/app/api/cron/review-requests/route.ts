import { sendDueReviewRequests } from "@onwei/core";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { reviewLinkSecret } from "../../../../lib/reviewLinkSecret";

// Daily at 11:00 IST (vercel.json): the "how's it going?" review email for
// orders delivered 5 days ago (owner, 2026-12-10). Each order is emailed once.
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
  const linkSecret = reviewLinkSecret();
  if (!linkSecret) return NextResponse.json({ ok: false }, { status: 500 });
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.onwei.in"
  ).replace(/\/$/, "");
  const sent = await sendDueReviewRequests(linkSecret, siteUrl);
  return NextResponse.json({ ok: true, sent });
}
