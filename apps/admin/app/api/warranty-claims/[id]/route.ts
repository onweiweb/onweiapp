import { setWarrantyClaimStatus } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";

const STATUS = z.enum(["NEW", "IN_REVIEW", "APPROVED", "DECLINED"]);
const bodySchema = z.object({
  from: STATUS,
  to: STATUS,
  staffNote: z.string().max(2000).nullable().optional(),
});

// Moves a warranty claim along (New, Looking into it, Approved, Declined).
export const PATCH = defineAdminRoute<typeof bodySchema, { id: string }>(
  { permission: "customer:view", body: bodySchema },
  async ({ staff, body, params }) => {
    const result = await setWarrantyClaimStatus(params.id, body, {
      staffUserId: staff.staffUserId,
    });
    if (result.ok) return NextResponse.json({ ok: true });
    return NextResponse.json(
      {
        ok: false,
        error: "Someone else already changed this claim. Refresh to see it.",
      },
      { status: 409 },
    );
  },
);
