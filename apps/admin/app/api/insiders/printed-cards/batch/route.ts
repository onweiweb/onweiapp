import { fillInsiderCodePool, MAX_CARDS_PER_BATCH } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";

// A new print run: makes `count` more card codes on top of the ones already
// made (owner, 2026-12-10, 200 more for the client). Insiders whose code isn't
// on a card yet get the first numbers of the batch. One fill at a time.
const bodySchema = z.object({
  count: z
    .number()
    .int({ error: "Use a whole number." })
    .min(1, { error: "Make at least 1 card." })
    .max(MAX_CARDS_PER_BATCH, {
      error: `Make at most ${MAX_CARDS_PER_BATCH} cards at a time.`,
    }),
});

export const POST = defineAdminRoute(
  { permission: "waitlist:manage", body: bodySchema },
  async ({ staff, body }) => {
    try {
      const result = await fillInsiderCodePool({
        staffUserId: staff.staffUserId,
        addCount: body.count,
      });
      return NextResponse.json({ ok: true, ...result });
    } catch (error) {
      console.error("[insiders] printed card batch failed", error);
      return NextResponse.json(
        {
          ok: false,
          error: "The cards couldn't be made. Nothing was changed. Try again.",
        },
        { status: 500 },
      );
    }
  },
);
