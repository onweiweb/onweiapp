import { setCouponActive } from "@onwei/core";
import { NextResponse } from "next/server";
import { triggerCatalogRevalidate } from "../../../_lib/triggerCatalogRevalidate";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";

const bodySchema = z.object({ isActive: z.boolean() });

export const PATCH = defineAdminRoute<typeof bodySchema, { id: string }>(
  { permission: "coupon:update", body: bodySchema },
  async ({ staff, body, params }) => {
    await setCouponActive(params.id, body.isActive, {
      staffUserId: staff.staffUserId,
    });
    // Product pages show prices and the Offers & gifts row from coupons.
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true });
  },
);
