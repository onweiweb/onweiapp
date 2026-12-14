import { listEmailContacts } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { emailFilterSchema } from "../_shared";

const PAGE_SIZE = 25;

const bodySchema = z.object({
  filter: emailFilterSchema,
  page: z.number().int().min(1).max(10_000).default(1),
});

// One page of the people an email can go to (Insiders, customers and
// newsletter subscribers, one row per address), plus the total.
export const POST = defineAdminRoute(
  { permission: "newsletter:manage", body: bodySchema },
  async ({ body }) => {
    const result = await listEmailContacts({
      filter: body.filter,
      page: body.page,
      pageSize: PAGE_SIZE,
    });
    return NextResponse.json({ ok: true, ...result, pageSize: PAGE_SIZE });
  },
);
