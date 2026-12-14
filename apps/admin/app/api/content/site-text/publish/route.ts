import { publishSiteContent } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../../_lib/triggerCatalogRevalidate";

// Makes every saved draft live and records a version (History tab).
const bodySchema = z.object({ note: z.string().max(200).optional() });

export const POST = defineAdminRoute(
  { permission: "content:manage", body: bodySchema },
  async ({ staff, body }) => {
    const result = await publishSiteContent(
      { staffUserId: staff.staffUserId },
      body.note,
    );
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: 400 },
      );
    }
    if (result.changed > 0) await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true, changed: result.changed });
  },
);
