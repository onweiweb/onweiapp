import {
  WARRANTY_LIMITS,
  WARRANTY_MEDIA_TYPES,
  WARRANTY_UPLOAD_PREFIX,
  checkWarrantyRateLimit,
  getClientIp,
} from "@onwei/core";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";

// Warranty claim photos and videos go straight from the browser to Blob
// storage (Vercel refuses request bodies over 4.5MB, phone videos are
// bigger). This route only hands out a short-lived upload permission, for
// the warranty/ folder, photo and video types and up to 50MB.
export async function POST(request: Request) {
  const body = (await request
    .json()
    .catch(() => null)) as HandleUploadBody | null;
  if (!body)
    return NextResponse.json({ ok: false, reason: "INVALID" }, { status: 400 });

  if (body.type === "blob.generate-client-token") {
    const { allowed } = await checkWarrantyRateLimit(
      getClientIp(request) ?? "unknown",
    );
    if (!allowed)
      return NextResponse.json(
        { ok: false, reason: "RATE_LIMITED" },
        { status: 429 },
      );
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(WARRANTY_UPLOAD_PREFIX))
          throw new Error("Uploads must go in the warranty folder.");
        return {
          allowedContentTypes: [...WARRANTY_MEDIA_TYPES],
          maximumSizeInBytes: WARRANTY_LIMITS.fileBytes,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[warranty upload]", error);
    return NextResponse.json({ ok: false, reason: "UPLOAD" }, { status: 400 });
  }
}
