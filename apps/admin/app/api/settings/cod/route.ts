import { updateStoreSettings } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../_lib/triggerCatalogRevalidate";

const money = (label: string) =>
  z
    .number({ error: `Enter ${label} in rupees.` })
    .min(0, `${label[0]!.toUpperCase()}${label.slice(1)} can't be below ₹0.`)
    .max(1_000_000);

const bodySchema = z.object({
  codEnabled: z.boolean(),
  codFee: money("the cash on delivery fee"),
  codMinOrder: money("the smallest cash on delivery order").nullable(),
  codMaxOrder: money("the largest cash on delivery order").nullable(),
  codPreorderEnabled: z.boolean(),
  partCodEnabled: z.boolean(),
  partCodPreorderEnabled: z.boolean(),
  partCodAdvance: money("the advance")
    .min(1, "The advance must be at least ₹1.")
    .max(100_000),
  partCodFee: money("the part payment fee"),
});

// The cash on delivery and part payment switches and their rules, on the
// COD money page (owner, 2026-12-16: each on its own for normal orders and
// pre-orders).
export const PATCH = defineAdminRoute(
  { permission: "settings:manage", body: bodySchema },
  async ({ staff, body }) => {
    if (
      body.codMinOrder !== null &&
      body.codMaxOrder !== null &&
      body.codMinOrder > body.codMaxOrder
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "The smallest cash on delivery order is bigger than the largest. Swap them.",
        },
        { status: 400 },
      );
    }
    await updateStoreSettings(body, { staffUserId: staff.staffUserId });
    await triggerCatalogRevalidate("site-setting");
    return NextResponse.json({ ok: true });
  },
);
