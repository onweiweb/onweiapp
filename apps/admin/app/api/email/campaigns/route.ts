import {
  createEmailCampaign,
  planEmailCampaign,
  prepareCampaignHtml,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import {
  NO_LINK_SECRET,
  emailContentSchema,
  emailSelectionSchema,
} from "../_shared";

const bodySchema = emailContentSchema.extend({
  selection: emailSelectionSchema,
});

// Starts a send: cleans and checks the email again, works out who gets it,
// and saves the send. Returns the addresses so the page can send them in
// batches (campaigns/[id]/send) and show progress.
export const POST = defineAdminRoute(
  { permission: "newsletter:manage", body: bodySchema },
  async ({ staff, body }) => {
    if (!process.env.INSIDER_LINK_SECRET) {
      return NextResponse.json(
        { ok: false, error: NO_LINK_SECRET },
        { status: 500 },
      );
    }
    const { html, check } = prepareCampaignHtml({
      html: body.html,
      images: {},
      kind: body.kind,
      subject: body.subject,
    });
    if (check.problems.length) {
      return NextResponse.json(
        { ok: false, error: check.problems[0] },
        { status: 400 },
      );
    }
    const plan = await planEmailCampaign({
      selection: body.selection,
      kind: body.kind,
      html,
      subject: body.subject,
    });
    if (plan.keys.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Nobody you chose can get this email." },
        { status: 400 },
      );
    }
    const campaign = await createEmailCampaign(
      {
        subject: body.subject,
        preheader: body.preheader,
        html,
        kind: body.kind,
        selection: body.selection,
        plannedCount: plan.keys.length,
      },
      { staffUserId: staff.staffUserId },
    );
    return NextResponse.json(
      { ok: true, id: campaign.id, keys: plan.keys },
      { status: 201 },
    );
  },
);
