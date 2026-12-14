import { prepareCampaignHtml, sendEmailCampaignTest } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { emailContentSchema, emailContext } from "../_shared";

const bodySchema = emailContentSchema.extend({
  to: z
    .string()
    .trim()
    .toLowerCase()
    .email("That email address doesn't look right."),
});

// Sends the email with sample values (Priya, WEI4821) to one address, so
// staff can see it in a real inbox first. Saves nothing.
export const POST = defineAdminRoute(
  {
    permission: "newsletter:manage",
    body: bodySchema,
    emptyBodyMessage: "Type the email address to send the test to.",
  },
  async ({ body }) => {
    // Cleaned again here: the page's copy is never trusted as it is.
    const { html } = prepareCampaignHtml({
      html: body.html,
      images: {},
      kind: body.kind,
    });
    const ok = await sendEmailCampaignTest({ ...body, html }, emailContext());
    if (!ok) {
      return NextResponse.json(
        { ok: false, error: "The test didn't send. Try again in a minute." },
        { status: 502 },
      );
    }
    return NextResponse.json({ ok: true });
  },
);
