import { planCampaign } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { fillContext, fillSchema, selectionSchema } from "../_shared";

const bodySchema = z.object({
  selection: selectionSchema,
  templateName: z.string().trim().min(1).max(200),
  category: z.enum(["UTILITY", "MARKETING"]),
  fill: fillSchema,
  allowRepeat: z.boolean().default(false),
});

// Counts who a send would reach and why others are left out. Counts only,
// no names or numbers. The real send checks the template with Gupshup again.
export const POST = defineAdminRoute(
  { permission: "waitlist:manage", body: bodySchema },
  async ({ body }) => {
    const { keys, ...plan } = await planCampaign({
      ...body,
      context: fillContext(),
    });
    return NextResponse.json({ ok: true, ...plan, willGet: keys.length });
  },
);
