import { changeReviewMedia } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_LABEL,
  safeFileName,
  uploadPublicFile,
} from "../../../../_lib/storage";
import { triggerCatalogRevalidate } from "../../../_lib/triggerCatalogRevalidate";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

function failure(error: unknown) {
  const tooMany =
    error instanceof Error && error.message.startsWith("too-many-media");
  return NextResponse.json(
    {
      ok: false,
      error: tooMany
        ? "This review already has 6 photos or videos. Remove one first."
        : "Couldn't find that review.",
    },
    { status: 400 },
  );
}

// Adds one photo or short video to a review. Multipart, so the file is
// checked by hand (no zod body).
export const POST = defineAdminRoute<never, { id: string }>(
  { permission: "review:moderate" },
  async ({ request, staff, params }) => {
    const formData = await request.formData().catch(() => null);
    const file = formData?.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Choose a photo or video to upload." },
        { status: 400 },
      );
    }
    if (![...PHOTO_TYPES, ...VIDEO_TYPES].includes(file.type)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Upload a JPEG, PNG or WebP photo, or an MP4, WebM or MOV video.",
        },
        { status: 400 },
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: `That file is too large, the limit is ${MAX_UPLOAD_LABEL}. Trim the video or use a shorter clip.`,
        },
        { status: 400 },
      );
    }
    try {
      const blob = await uploadPublicFile(
        `reviews/${params.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`,
        file,
      );
      const review = await changeReviewMedia(
        params.id,
        { add: blob.url },
        { staffUserId: staff.staffUserId },
      );
      await triggerCatalogRevalidate();
      return NextResponse.json(
        { ok: true, mediaUrls: review.mediaUrls },
        { status: 201 },
      );
    } catch (error) {
      console.error(error);
      return failure(error);
    }
  },
);

const removeSchema = z.object({ url: z.string().url() });

// Takes one photo or video off a review. The file stays in storage.
export const DELETE = defineAdminRoute<typeof removeSchema, { id: string }>(
  { permission: "review:moderate", body: removeSchema },
  async ({ body, staff, params }) => {
    try {
      const review = await changeReviewMedia(
        params.id,
        { remove: body.url },
        { staffUserId: staff.staffUserId },
      );
      await triggerCatalogRevalidate();
      return NextResponse.json({ ok: true, mediaUrls: review.mediaUrls });
    } catch (error) {
      console.error(error);
      return failure(error);
    }
  },
);
