import {
  META_MATCH_COOKIE,
  getAccountSummary,
  metaMatchForPixel,
  metaUserForCustomer,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { customerIdFrom, readCookie } from "../../_lib/requestAuth";

export const dynamic = "force-dynamic";

/** Who is signed in, for the header, the entry pop-up and checkout. */
export async function GET(request: Request) {
  const customerId = await customerIdFrom(request);
  const account = customerId ? await getAccountSummary(customerId) : null;
  if (!account) {
    const response = NextResponse.json({ ok: true, signedIn: false });
    if (readCookie(request, META_MATCH_COOKIE))
      response.cookies.set(META_MATCH_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  }
  const response = NextResponse.json({
    ok: true,
    signedIn: true,
    name: account.name,
    email: account.emailVerified ? account.email : null,
    phone: account.phoneVerified ? account.phone : null,
    insider: account.insider
      ? { code: account.insider.code, percent: account.insider.percent }
      : null,
  });
  await setMetaMatchCookie(request, response, customerId!);
  return response;
}

/**
 * Manual advanced matching (Meta): the signed-in shopper's details, hashed
 * here, kept in a cookie the pixel reads when it starts (root layout), so
 * Meta can tie this browser's events to the person. Nothing readable is
 * stored, only SHA-256 hashes. Never when ad cookies were declined.
 */
async function setMetaMatchCookie(
  request: Request,
  response: NextResponse,
  customerId: string,
): Promise<void> {
  if (readCookie(request, "onwei_cookie_choice") === "denied") {
    if (readCookie(request, META_MATCH_COOKIE))
      response.cookies.set(META_MATCH_COOKIE, "", { path: "/", maxAge: 0 });
    return;
  }
  try {
    const match = metaMatchForPixel(await metaUserForCustomer(customerId));
    const value = Buffer.from(JSON.stringify(match)).toString("base64url");
    if (readCookie(request, META_MATCH_COOKIE) === value) return;
    response.cookies.set(META_MATCH_COOKIE, value, {
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
    });
  } catch (error) {
    console.error("[meta] match cookie failed", error);
  }
}
