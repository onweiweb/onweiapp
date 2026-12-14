import { isSafePreviewPath } from "@onwei/core";
import { draftMode } from "next/headers";
import { NextResponse } from "next/server";

// "Exit preview" on the preview bar: back to what shoppers see.
export async function POST(request: Request) {
  (await draftMode()).disable();
  const url = new URL(request.url);
  const form = await request.formData().catch(() => null);
  const to = String(form?.get("to") ?? "/");
  return NextResponse.redirect(
    new URL(isSafePreviewPath(to) ? to : "/", url.origin),
    303,
  );
}
