import { removeProductImage, setMainProductImage } from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../../../_lib/triggerCatalogRevalidate";

export const DELETE = defineAdminRoute<never, { id: string; imageId: string }>(
  { permission: "productImage:manage" },
  async ({ staff, params }) => {
    try {
      await removeProductImage(params.imageId, {
        staffUserId: staff.staffUserId,
      });
      await triggerCatalogRevalidate();
      return NextResponse.json({ ok: true });
    } catch {
      return NextResponse.json(
        { ok: false, error: "Couldn't find that image." },
        { status: 404 },
      );
    }
  },
);

/** Makes this photo the product's main photo. */
export const PATCH = defineAdminRoute<never, { id: string; imageId: string }>(
  { permission: "productImage:manage" },
  async ({ staff, params }) => {
    const ok = await setMainProductImage(params.id, params.imageId, {
      staffUserId: staff.staffUserId,
    });
    if (!ok)
      return NextResponse.json(
        { ok: false, error: "Couldn't find that image." },
        { status: 404 },
      );
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true });
  },
);
