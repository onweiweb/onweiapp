import { PHOTO_FOCUS_VALUES, resetSitePhoto, saveSitePhoto } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../../_lib/triggerCatalogRevalidate";

// One storefront photo spot (admin Site photos): change its description,
// focus, or remove its phone photo (PATCH); back to the original (DELETE).
const bodySchema = z.object({
  altText: z.string().max(200).nullable().optional(),
  focus: z.enum(PHOTO_FOCUS_VALUES).optional(),
  /** Only null is allowed here: removes the phone photo. */
  mobileImageUrl: z.null().optional(),
});

export const PATCH = defineAdminRoute<typeof bodySchema, { slot: string }>(
  {
    permission: "content:manage",
    body: bodySchema,
    emptyBodyMessage: "Nothing to update.",
  },
  async ({ staff, body, params }) => {
    const saved = await saveSitePhoto(params.slot, body, {
      staffUserId: staff.staffUserId,
    });
    if (!saved.ok) {
      return NextResponse.json(
        { ok: false, error: saved.error },
        { status: 400 },
      );
    }
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true });
  },
);

export const DELETE = defineAdminRoute<z.ZodType, { slot: string }>(
  { permission: "content:manage" },
  async ({ staff, params }) => {
    const reset = await resetSitePhoto(params.slot, {
      staffUserId: staff.staffUserId,
    });
    if (!reset.ok) {
      return NextResponse.json(
        { ok: false, error: reset.error },
        { status: 404 },
      );
    }
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true });
  },
);
