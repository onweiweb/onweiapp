import { getSiteSetting, signInSwitches } from "@onwei/core";
import { NextResponse } from "next/server";

// Which sign-in codes are switched on (admin Settings > Sign-in codes), so the
// sign-in boxes only offer those. The request-otp route checks the same
// switches, so an old page still can't use a switched-off channel.
// Same answer for everyone, so Vercel keeps it 30s at the edge (audit
// 2026-12-12): a switch flipped in admin shows within about 30 seconds.
export async function GET() {
  const setting = await getSiteSetting();
  return NextResponse.json(signInSwitches(setting), {
    headers: { "Cache-Control": "public, max-age=0, s-maxage=30" },
  });
}
