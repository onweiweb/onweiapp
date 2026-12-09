import { createFaq } from "@onwei/core";
import { prisma } from "@onwei/database";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../../_lib/triggerCatalogRevalidate";

const bodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Write the question.")
    .max(200, "Keep the question under 200 characters."),
  answer: z
    .string()
    .trim()
    .min(1, "Write the answer.")
    .max(2000, "Keep the answer under 2,000 characters."),
});

// Adds a question to this product's FAQs, at the end of the list.
export const POST = defineAdminRoute<typeof bodySchema, { id: string }>(
  { permission: "product:update", body: bodySchema },
  async ({ staff, body, params }) => {
    const product = await prisma.product.findFirst({
      where: { id: params.id, deletedAt: null },
      select: { id: true },
    });
    if (!product)
      return NextResponse.json(
        { ok: false, error: "Couldn't find that product." },
        { status: 404 },
      );
    const last = await prisma.faq.findFirst({
      where: { productId: product.id },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    const faq = await createFaq(
      {
        productId: product.id,
        question: body.question,
        answer: body.answer,
        sortOrder: (last?.sortOrder ?? 0) + 1,
      },
      { staffUserId: staff.staffUserId },
    );
    await triggerCatalogRevalidate();
    return NextResponse.json({ ok: true, faq });
  },
);
