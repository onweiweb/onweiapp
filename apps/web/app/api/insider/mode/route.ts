import { getEffectiveJoinMode, getSiteSetting } from "@onwei/core";
import { NextResponse } from "next/server";

// The Insiders pop-up asks this when it opens (client feedback 2026-12-22:
// joining opens over the page instead of going to /insiders), so it shows the
// same form /insiders would: the Insider-number and apply form when joining is
// invite-only, the open signup form otherwise. Short cache: it changes only
// when staff switch the join mode or site mode.
export async function GET() {
  try {
    const [mode, { instagramUrl }] = await Promise.all([
      getEffectiveJoinMode(),
      getSiteSetting(),
    ]);
    return NextResponse.json(
      { ok: true, inviteOnly: mode === "INVITE_OR_APPLY", instagramUrl },
      { headers: { "Cache-Control": "public, max-age=30, s-maxage=30" } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, reason: "UNAVAILABLE" },
      { status: 503 },
    );
  }
}
