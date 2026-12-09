import { deleteFaq, updateFaq } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../_lib/triggerCatalogRevalidate";

const bodySchema = z.object({
  question: z.string().trim().min(3, "Write the question.").max(200).optional(),
  answer: z.string().trim().min(1, "Write the answer.").max(2000).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

const missing = () =>
  NextResponse.json(
    { ok: false, error: "That question no longer exists." },
    { status: 404 },
  );

export const PATCH = defineAdminRoute<typeof bodySchema, { faqId: string }>(
  {
    permission: "product:update",
    body: bodySchema,
    emptyBodyMessage: "Nothing to update.",
  },
  async ({ staff, body, params }) => {
    try {
      const faq = await updateFaq(params.faqId, body, {
        staffUserId: staff.staffUserId,
      });
      await triggerCatalogRevalidate();
      return NextResponse.json({ ok: true, faq });
    } catch {
      return missing();
    }
  },
);

export const DELETE = defineAdminRoute<never, { faqId: string }>(
  { permission: "product:update" },
  async ({ staff, params }) => {
    try {
      await deleteFaq(params.faqId, { staffUserId: staff.staffUserId });
      await triggerCatalogRevalidate();
      return NextResponse.json({ ok: true });
    } catch {
      return missing();
    }
  },
);
