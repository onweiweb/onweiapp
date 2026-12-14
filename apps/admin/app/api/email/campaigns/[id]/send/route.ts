import { EMAIL_SEND_BATCH, sendEmailCampaignBatch } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../../_lib/defineAdminRoute";
import { NO_LINK_SECRET, emailContext } from "../../../_shared";

// One batch of a send (one request to Resend). The page calls this until
// everyone is done, or staff press Stop. Each person is checked again.
export const maxDuration = 60;

const bodySchema = z.object({
  keys: z
    .array(z.string().trim().toLowerCase().min(3).max(320))
    .min(1)
    .max(EMAIL_SEND_BATCH),
});

export const POST = defineAdminRoute<typeof bodySchema, { id: string }>(
  { permission: "newsletter:manage", body: bodySchema },
  async ({ body, params }) => {
    const context = emailContext();
    if (!context.secret) {
      return NextResponse.json(
        { ok: false, error: NO_LINK_SECRET },
        { status: 500 },
      );
    }
    const result = await sendEmailCampaignBatch(params.id, body.keys, context);
    if ("error" in result) {
      return NextResponse.json(
        {
          ok: false,
          error: "This send isn't there any more. Reload the page.",
        },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true, ...result });
  },
);
