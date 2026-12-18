import { META_MATCH_COOKIE } from "@onwei/core";
import { NextResponse } from "next/server";
import { customerIdFrom, readCookie } from "../../_lib/requestAuth";
import { sessionBodyFor, setMetaMatchCookie } from "../../_lib/sessionInfo";

export const dynamic = "force-dynamic";

/** Who is signed in, for the header, the entry pop-up and checkout. */
export async function GET(request: Request) {
  const customerId = await customerIdFrom(request);
  const body = customerId ? await sessionBodyFor(customerId) : null;
  if (!body) {
    const response = NextResponse.json({ ok: true, signedIn: false });
    if (readCookie(request, META_MATCH_COOKIE))
      response.cookies.set(META_MATCH_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  }
  const response = NextResponse.json({ ok: true, ...body });
  await setMetaMatchCookie(request, response, customerId!);
  return response;
}
