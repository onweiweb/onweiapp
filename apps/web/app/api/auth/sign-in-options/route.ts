import { getSiteSetting, signInSwitches } from "@onwei/core";
import { NextResponse } from "next/server";

// Which sign-in codes are switched on (admin Settings > Sign-in codes), so the
// sign-in boxes only offer those. The request-otp route checks the same
// switches, so an old page still can't use a switched-off channel.
export async function GET() {
  const setting = await getSiteSetting();
  return NextResponse.json(signInSwitches(setting), {
    headers: { "Cache-Control": "no-store" },
  });
}
