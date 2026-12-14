import { releaseFailedEmails } from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../../../_lib/defineAdminRoute";

// "Send again to the ones that failed": frees their failed rows and returns
// the addresses, which the page then sends through campaigns/[id]/send.
export const POST = defineAdminRoute<never, { id: string }>(
  { permission: "newsletter:manage" },
  async ({ staff, params }) => {
    const keys = await releaseFailedEmails(params.id, {
      staffUserId: staff.staffUserId,
    });
    return NextResponse.json({ ok: true, keys });
  },
);
