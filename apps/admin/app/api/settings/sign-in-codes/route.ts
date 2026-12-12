import { hasAnySignInChannel, updateSiteSetting } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../_lib/triggerCatalogRevalidate";

// Settings > Sign-in codes: switch email, SMS and WhatsApp codes on or off
// (owner, 2026-12-12). At least one stays on. The change is audit-logged by
// updateSiteSetting, since it decides how shoppers get into their accounts.
const bodySchema = z.object({
  email: z.boolean(),
  sms: z.boolean(),
  whatsapp: z.boolean(),
});

export const PATCH = defineAdminRoute(
  { permission: "settings:manage", body: bodySchema },
  async ({ staff, body }) => {
    if (!hasAnySignInChannel(body)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Keep at least one way on, or nobody can sign in or check out.",
        },
        { status: 400 },
      );
    }
    await updateSiteSetting(
      {
        signInEmail: body.email,
        signInSms: body.sms,
        signInWhatsapp: body.whatsapp,
      },
      { staffUserId: staff.staffUserId },
    );
    await triggerCatalogRevalidate("site-setting");
    return NextResponse.json({ ok: true });
  },
);
