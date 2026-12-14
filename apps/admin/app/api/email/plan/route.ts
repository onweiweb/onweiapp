import { planEmailCampaign } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { emailKindSchema, emailSelectionSchema } from "../_shared";

const bodySchema = z.object({
  selection: emailSelectionSchema,
  kind: emailKindSchema,
  html: z.string().max(600_000).default(""),
  subject: z.string().max(200).default(""),
});

// Counts who an email would reach and why others are left out. Counts
// only, no names or addresses.
export const POST = defineAdminRoute(
  { permission: "newsletter:manage", body: bodySchema },
  async ({ body }) => {
    const plan = await planEmailCampaign(body);
    return NextResponse.json({
      ok: true,
      matched: plan.matched,
      unsubscribed: plan.unsubscribed,
      noPermission: plan.noPermission,
      missingValue: plan.missingValue,
      willGet: plan.willGet,
      overLimit: plan.overLimit,
    });
  },
);
