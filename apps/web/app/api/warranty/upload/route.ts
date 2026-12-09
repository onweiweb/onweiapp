import {
  WARRANTY_LIMITS,
  WARRANTY_MEDIA_TYPES,
  WARRANTY_UPLOAD_PREFIX,
  checkWarrantyRateLimit,
  getClientIp,
} from "@onwei/core";
import { issueSignedToken } from "@vercel/blob";
import {
  handleUploadPresigned,
  type HandleUploadPresignedBody,
} from "@vercel/blob/client";
import { NextResponse } from "next/server";

// Warranty claim photos and videos go straight from the browser to Blob
// storage (Vercel refuses request bodies over 4.5MB, phone videos are
// bigger). This route only hands out a short-lived presigned upload URL for
// one file in the warranty/ folder, photo and video types, up to 50MB. The
// web project reaches the Blob store through Vercel OIDC (BLOB_STORE_ID),
// not a read-write token.
export async function POST(request: Request) {
  const body = (await request
    .json()
    .catch(() => null)) as HandleUploadPresignedBody | null;
  if (!body)
    return NextResponse.json({ ok: false, reason: "INVALID" }, { status: 400 });

  if (body.type === "blob.generate-presigned-url") {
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
    const result = await handleUploadPresigned({
      body,
      request,
      getSignedToken: async (pathname) => {
        if (!pathname.startsWith(WARRANTY_UPLOAD_PREFIX))
          throw new Error("Uploads must go in the warranty folder.");
        const limits = {
          allowedContentTypes: [...WARRANTY_MEDIA_TYPES],
          maximumSizeInBytes: WARRANTY_LIMITS.fileBytes,
        };
        const token = await issueSignedToken({
          pathname,
          operations: ["put"],
          validUntil: Date.now() + 15 * 60 * 1000,
          ...limits,
        });
        return { token, urlOptions: { ...limits, addRandomSuffix: true } };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[warranty upload]", error);
    return NextResponse.json({ ok: false, reason: "UPLOAD" }, { status: 400 });
  }
}
