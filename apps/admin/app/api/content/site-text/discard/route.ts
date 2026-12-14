import { discardSiteContentDrafts } from "@onwei/core";
import { NextResponse } from "next/server";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";

// Throws away every unpublished change. The live site is not touched.
export const POST = defineAdminRoute(
  { permission: "content:manage" },
  async ({ staff }) => {
    const result = await discardSiteContentDrafts({
      staffUserId: staff.staffUserId,
    });
    return NextResponse.json(result);
  },
);
