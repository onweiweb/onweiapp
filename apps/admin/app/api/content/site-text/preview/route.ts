import { createPreviewToken, isSafePreviewPath } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";

// A 10-minute link that shows a storefront page with unpublished words.
const bodySchema = z.object({ path: z.string().min(1).max(300) });

export const POST = defineAdminRoute(
  { permission: "content:manage", body: bodySchema },
  async ({ body }) => {
    const webAppUrl = process.env.WEB_APP_URL?.replace(/\/$/, "");
    const secret = process.env.REVALIDATE_SECRET;
    if (!webAppUrl || !secret) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Preview isn't set up on this server yet (the storefront link is missing). Ask your developer.",
        },
        { status: 503 },
      );
    }
    if (!isSafePreviewPath(body.path)) {
      return NextResponse.json(
        { ok: false, error: "That page can't be previewed." },
        { status: 400 },
      );
    }
    const token = createPreviewToken(body.path, secret);
    return NextResponse.json({
      ok: true,
      url: `${webAppUrl}/api/preview?token=${encodeURIComponent(token)}`,
    });
  },
);
