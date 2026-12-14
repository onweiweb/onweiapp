import { restoreSiteContentVersion } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../../_lib/triggerCatalogRevalidate";

// History tab: puts the site's words and menus back to an earlier publish.
const bodySchema = z.object({ versionId: z.string().min(1).max(60) });

export const POST = defineAdminRoute(
  { permission: "content:manage", body: bodySchema },
  async ({ staff, body }) => {
    const result = await restoreSiteContentVersion(body.versionId, {
      staffUserId: staff.staffUserId,
    });
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: 404 },
      );
    }
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true });
  },
);
