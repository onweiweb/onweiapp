import {
  META_MATCH_COOKIE,
  getAccountSummary,
  metaMatchForPixel,
  metaUserForCustomer,
} from "@onwei/core";
import type { NextResponse } from "next/server";
import { readCookie } from "./requestAuth";

/** What the browser keeps about the signed-in shopper (header, bag, checkout). */
export interface SessionBody {
  signedIn: true;
  name: string | null;
  email: string | null;
  phone: string | null;
  insider: { code: string; percent: number } | null;
}

/**
 * The signed-in shopper, as /api/auth/session sends it. Also sent with a
 * successful sign-in, so the browser needn't ask again (owner, 2026-12-18).
 */
export async function sessionBodyFor(
  customerId: string,
): Promise<SessionBody | null> {
  const account = await getAccountSummary(customerId);
  if (!account) return null;
  return {
    signedIn: true,
    name: account.name,
    email: account.emailVerified ? account.email : null,
    phone: account.phoneVerified ? account.phone : null,
    insider: account.insider
      ? { code: account.insider.code, percent: account.insider.percent }
      : null,
  };
}

/**
 * Manual advanced matching (Meta): the signed-in shopper's details, hashed
 * here, kept in a cookie the pixel reads when it starts (root layout), so
 * Meta can tie this browser's events to the person. Nothing readable is
 * stored, only SHA-256 hashes. Never when ad cookies were declined.
 */
export async function setMetaMatchCookie(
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
