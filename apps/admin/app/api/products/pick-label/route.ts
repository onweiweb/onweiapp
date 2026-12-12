import { updateSiteSetting } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../_lib/triggerCatalogRevalidate";

// Products > Order on the shop: the text of the pill on picked products
// ("Onwei loves" by default, owner 2026-12-12).
const bodySchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, { error: "Write the words for the pill." })
    .max(24, { error: "Keep it to 24 letters or fewer so it fits the photo." }),
});

export const PATCH = defineAdminRoute(
  { permission: "product:update", body: bodySchema },
  async ({ staff, body }) => {
    await updateSiteSetting(
      { pickBadgeLabel: body.label },
      { staffUserId: staff.staffUserId },
    );
    await triggerCatalogRevalidate("site-setting");
    return NextResponse.json({ ok: true });
  },
);
