import { saveCoupon } from "@onwei/core";
import { NextResponse } from "next/server";
import { triggerCatalogRevalidate } from "../../../_lib/triggerCatalogRevalidate";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { couponDraftSchema } from "../../builder/_schema";

export const PUT = defineAdminRoute<typeof couponDraftSchema, { id: string }>(
  { permission: "coupon:update", body: couponDraftSchema },
  async ({ staff, body, params }) => {
    const result = await saveCoupon(
      body,
      { staffUserId: staff.staffUserId },
      params.id,
    );
    if (!result.ok)
      return NextResponse.json(
        { ok: false, errors: result.errors },
        { status: 400 },
      );
    // Product pages show prices and the Offers & gifts row from coupons.
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true, id: result.id });
  },
);
