import { EMAIL_HTML_MAX_BYTES, prepareCampaignHtml } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { emailKindSchema } from "../_shared";

const bodySchema = z.object({
  html: z
    .string()
    .min(1, "Choose the email's HTML file.")
    .max(
      EMAIL_HTML_MAX_BYTES,
      "That file is over 500KB. Ask the AI to make it smaller.",
    ),
  /** File name to uploaded https address. */
  images: z
    .record(
      z.string().max(300),
      z.string().url().startsWith("https://").max(1000),
    )
    .default({}),
  kind: emailKindSchema,
  subject: z.string().max(200).default(""),
});

// Cleans an uploaded email, connects its images and checks it. Saves
// nothing: the page keeps the result and sends it with the campaign.
export const POST = defineAdminRoute(
  { permission: "newsletter:manage", body: bodySchema },
  async ({ body }) => {
    const result = prepareCampaignHtml(body);
    return NextResponse.json({ ok: true, ...result });
  },
);
