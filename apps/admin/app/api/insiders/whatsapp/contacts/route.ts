import { listContacts } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { contactFilterSchema } from "../_shared";

const PAGE_SIZE = 25;

const bodySchema = z.object({
  filter: contactFilterSchema,
  page: z.number().int().min(1).max(10_000).default(1),
});

// One page of the people a WhatsApp can go to (Insiders and customers, one
// row per number), plus how many match the filter in total.
export const POST = defineAdminRoute(
  { permission: "waitlist:manage", body: bodySchema },
  async ({ body }) => {
    const result = await listContacts({
      filter: body.filter,
      page: body.page,
      pageSize: PAGE_SIZE,
    });
    return NextResponse.json({ ok: true, ...result, pageSize: PAGE_SIZE });
  },
);
