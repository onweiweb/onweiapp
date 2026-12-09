import { createInstagramPhoto } from "@onwei/core";
import { prisma } from "@onwei/database";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../../_lib/triggerCatalogRevalidate";
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_LABEL,
  safeFileName,
  uploadPublicFile,
} from "../../../../_lib/storage";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Instagram strip photo from a file (owner, 2026-12-10: no more pasting
// image links). Multipart, so the file is checked by hand. Goes to the end
// of the strip.
export const POST = defineAdminRoute(
  { permission: "content:manage" },
  async ({ request, staff }) => {
    const formData = await request.formData().catch(() => null);
    const file = formData?.get("file");
    const altText = String(formData?.get("altText") ?? "").trim();
    if (!(file instanceof File))
      return NextResponse.json(
        { ok: false, error: "Choose a photo to upload." },
        { status: 400 },
      );
    if (!ALLOWED_TYPES.includes(file.type))
      return NextResponse.json(
        { ok: false, error: "Please upload a JPEG, PNG or WebP photo." },
        { status: 400 },
      );
    if (file.size > MAX_UPLOAD_BYTES)
      return NextResponse.json(
        {
          ok: false,
          error: `That photo is too large, the limit is ${MAX_UPLOAD_LABEL}.`,
        },
        { status: 400 },
      );
    const blob = await uploadPublicFile(
      `instagram/${crypto.randomUUID()}-${safeFileName(file.name)}`,
      file,
    );
    const last = await prisma.instagramPhoto.findFirst({
      where: { isActive: true },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    const photo = await createInstagramPhoto(
      {
        imageUrl: blob.url,
        altText: altText.slice(0, 200) || null,
        sortOrder: (last?.sortOrder ?? -1) + 1,
      },
      { staffUserId: staff.staffUserId },
    );
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true, photo }, { status: 201 });
  },
);
