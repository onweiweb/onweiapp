import { saveShopOrder } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../_lib/triggerCatalogRevalidate";

// Products > Order on the shop: saves the order of one category's products
// (owner, 2026-12-12). The full list is sent, so a stale page can't save half.
const bodySchema = z.object({
  categoryId: z.string().min(1),
  productIds: z.array(z.string().min(1)).min(1).max(500),
});

export const PUT = defineAdminRoute(
  { permission: "product:update", body: bodySchema },
  async ({ staff, body }) => {
    const result = await saveShopOrder(body.categoryId, body.productIds, {
      staffUserId: staff.staffUserId,
    });
    if (!result.ok)
      return NextResponse.json(
        {
          ok: false,
          error:
            "The product list changed since you opened this page. Refresh and try again.",
        },
        { status: 409 },
      );
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true });
  },
);
