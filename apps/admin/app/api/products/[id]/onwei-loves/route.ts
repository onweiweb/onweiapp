import { setOnweiLoves } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../../_lib/triggerCatalogRevalidate";

// Turns the "Onwei loves" pill on a product's photo on or off.
const bodySchema = z.object({ on: z.boolean() });

export const PUT = defineAdminRoute<typeof bodySchema, { id: string }>(
  { permission: "product:update", body: bodySchema },
  async ({ staff, body, params }) => {
    const ok = await setOnweiLoves(params.id, body.on, {
      staffUserId: staff.staffUserId,
    });
    if (!ok)
      return NextResponse.json(
        { ok: false, error: "Couldn't find that product." },
        { status: 404 },
      );
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true });
  },
);
