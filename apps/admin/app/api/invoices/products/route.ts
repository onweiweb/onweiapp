import { ProductTaxError, saveProductTaxRows } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";

const bodySchema = z.object({
  rows: z
    .array(
      z.object({
        id: z.string().min(1),
        hsnCode: z.string().max(8).nullable(),
        gstRate: z.number().min(0).max(40).nullable(),
      }),
    )
    .max(500),
});

// HSN code and GST rate for many products at once (Invoices > Products).
export const PATCH = defineAdminRoute(
  { permission: "product:update", body: bodySchema },
  async ({ staff, body }) => {
    try {
      const saved = await saveProductTaxRows(
        body.rows.map((r) => ({ ...r, hsnCode: r.hsnCode?.trim() || null })),
        { staffUserId: staff.staffUserId },
      );
      return NextResponse.json({ ok: true, saved });
    } catch (error) {
      if (error instanceof ProductTaxError)
        return NextResponse.json(
          { ok: false, error: error.message },
          { status: 400 },
        );
      throw error;
    }
  },
);
