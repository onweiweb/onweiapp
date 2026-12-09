import { updateCategory } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../_lib/triggerCatalogRevalidate";

// Every field is optional: an omitted field is left alone, null clears it.
const bodySchema = z.object({
  name: z.string().trim().optional(),
  slug: z.string().trim().optional(),
  parentId: z.string().nullable().optional(),
  // Page banner, an uploaded file's https link (or null to remove it).
  imageUrl: z
    .string()
    .refine((value) => value.startsWith("https://"), {
      error: "Upload the banner again, that link doesn't look right.",
    })
    .nullable()
    .optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().optional(),
  metaTitle: z.string().nullable().optional(),
  metaDescription: z.string().nullable().optional(),
  // Product page trust strip for this category.
  trustHeading: z
    .string()
    .trim()
    .max(80, { error: "Keep the heading under 80 characters." })
    .nullable()
    .transform((value) => value || null)
    .optional(),
  trustPoints: z
    .array(
      z
        .string()
        .trim()
        .max(120, { error: "Keep each point under 120 characters." }),
    )
    .max(8, { error: "Use up to 8 points." })
    .transform((points) => points.filter(Boolean))
    .optional(),
});

export const PATCH = defineAdminRoute<typeof bodySchema, { id: string }>(
  {
    permission: "category:update",
    body: bodySchema,
    emptyBodyMessage: "Nothing to update.",
  },
  async ({ staff, body, params }) => {
    try {
      const category = await updateCategory(params.id, body, {
        staffUserId: staff.staffUserId,
      });
      await triggerCatalogRevalidate();
      return NextResponse.json({ ok: true, category });
    } catch {
      return NextResponse.json(
        { ok: false, error: "Couldn't find that category." },
        { status: 404 },
      );
    }
  },
);
