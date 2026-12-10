import { findSitePhotoSlot, saveSitePhoto } from "@onwei/core";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { defineAdminRoute } from "../../../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../../../_lib/triggerCatalogRevalidate";
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_LABEL,
  safeFileName,
  uploadPublicFile,
} from "../../../../../_lib/storage";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Replaces one storefront photo (admin Site photos). Form fields: "file",
// and "version" = "main" (default) or "phone" for spots with a phone photo.
export const POST = defineAdminRoute<z.ZodType, { slot: string }>(
  { permission: "content:manage" },
  async ({ request, staff, params }) => {
    const key = params.slot;
    const slot = findSitePhotoSlot(key);
    if (!slot) {
      return NextResponse.json(
        { ok: false, error: "That photo spot doesn't exist." },
        { status: 404 },
      );
    }
    const formData = await request.formData().catch(() => null);
    const file = formData?.get("file");
    const version = String(formData?.get("version") ?? "main");
    if (version !== "main" && version !== "phone") {
      return NextResponse.json(
        { ok: false, error: "Choose the computer or phone photo." },
        { status: 400 },
      );
    }
    if (version === "phone" && !slot.hasMobile) {
      return NextResponse.json(
        { ok: false, error: "This spot has no separate phone photo." },
        { status: 400 },
      );
    }
    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Choose a photo to upload." },
        { status: 400 },
      );
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { ok: false, error: "Please upload a JPEG, PNG or WebP photo." },
        { status: 400 },
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: `That photo is too large, the limit is ${MAX_UPLOAD_LABEL}.`,
        },
        { status: 400 },
      );
    }
    const blob = await uploadPublicFile(
      `site-photos/${key}/${crypto.randomUUID()}-${safeFileName(file.name)}`,
      file,
    );
    const saved = await saveSitePhoto(
      key,
      version === "phone"
        ? { mobileImageUrl: blob.url }
        : { imageUrl: blob.url },
      { staffUserId: staff.staffUserId },
    );
    if (!saved.ok) {
      return NextResponse.json(
        { ok: false, error: saved.error },
        { status: 400 },
      );
    }
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true, url: blob.url });
  },
);
