import { resendMetaEvents } from "@onwei/core";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

// Vercel Cron (vercel.json), hourly, with "Authorization: Bearer
// CRON_SECRET": sends Meta again the events that failed because Meta was
// down or busy, and deletes log rows older than 30 days.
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
  const result = await resendMetaEvents();
  return NextResponse.json({ ok: true, ...result });
}
