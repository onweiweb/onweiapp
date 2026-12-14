import { verifyPreviewToken } from "@onwei/core";
import { draftMode } from "next/headers";
import { NextResponse } from "next/server";

// Admin "Preview" (Website content > Site text) opens this with a signed,
// 10-minute link. It switches on Next draft mode for this browser only, so
// the page shows unpublished words; shoppers never get the cookie.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const secret = process.env.REVALIDATE_SECRET;
  const token = url.searchParams.get("token") ?? "";
  const check = secret
    ? verifyPreviewToken(token, secret)
    : ({ ok: false, reason: "INVALID" } as const);
  if (!check.ok) {
    return new NextResponse(
      check.reason === "EXPIRED"
        ? "This preview link has run out. Press Preview in admin again."
        : "This preview link doesn't work. Press Preview in admin again.",
      { status: 403, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  (await draftMode()).enable();
  return NextResponse.redirect(new URL(check.path, url.origin), 307);
}
