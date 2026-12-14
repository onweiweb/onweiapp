import { saveSiteContentDraft } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";

// Site text (Website content): saves changed words and menu order as drafts.
// Nothing changes for shoppers until Publish, so no storefront ping here.
const layoutEntry = z.object({
  id: z.string().min(1).max(60),
  hidden: z.boolean().optional(),
});
const bodySchema = z.object({
  text: z.record(z.string().max(120), z.string().max(2000)).optional(),
  layouts: z
    .record(z.string().max(60), z.array(layoutEntry).max(50))
    .optional(),
});

export const PUT = defineAdminRoute(
  {
    permission: "content:manage",
    body: bodySchema,
    emptyBodyMessage: "Nothing to save.",
  },
  async ({ staff, body }) => {
    const saved = await saveSiteContentDraft(body, {
      staffUserId: staff.staffUserId,
    });
    if (!saved.ok) {
      return NextResponse.json(
        { ok: false, error: saved.error },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true, changed: saved.changed });
  },
);
