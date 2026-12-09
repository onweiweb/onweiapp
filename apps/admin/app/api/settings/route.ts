import {
  canStartPreorderMode,
  getSiteSetting,
  isValidEmail,
  updateSiteSetting,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../_lib/triggerCatalogRevalidate";

// These links are rendered as <a href> in the storefront footer, so only
// plain web addresses are accepted. A value like "javascript:..." would run
// when a visitor clicks it. An empty string or null clears the link.
const URL_MESSAGE = "Enter a full web address starting with https://";

const linkField = z
  .string()
  .nullable()
  .refine(
    (value) => {
      if (value === null || value === "") return true;
      try {
        const { protocol } = new URL(value);
        return protocol === "https:" || protocol === "http:";
      } catch {
        return false;
      }
    },
    { error: URL_MESSAGE },
  )
  .optional();

const bodySchema = z.object({
  siteMode: z.enum(["WAITLIST", "PREORDERS", "LIVE"]).optional(),
  launchAt: z
    .unknown()
    .optional()
    .transform((value) =>
      typeof value === "string" && !Number.isNaN(Date.parse(value))
        ? new Date(value)
        : undefined,
    ),
  // A date, or null to clear it. Anything else is ignored.
  publicLaunchAt: z
    .unknown()
    .optional()
    .transform((value) =>
      value === null
        ? null
        : typeof value === "string" && !Number.isNaN(Date.parse(value))
          ? new Date(value)
          : undefined,
    ),
  showCountdown: z.boolean().optional(),
  allowInternationalPhone: z.boolean().optional(),
  showBlogOnWaitlist: z.boolean().optional(),
  instagramUrl: linkField,
  linkedinUrl: linkField,
  facebookUrl: linkField,
  youtubeUrl: linkField,
  spotifyUrl: linkField,
  contactAddress: z.string().trim().max(300).nullable().optional(),
  contactPhone: z.string().trim().max(30).nullable().optional(),
  contactEmail: z
    .string()
    .trim()
    .nullable()
    .refine((value) => !value || isValidEmail(value), {
      error: "That support email doesn't look right.",
    })
    .optional(),
  // Company and Grievance Officer details (footer, Contact, Terms).
  companyName: z.string().trim().max(120).nullable().optional(),
  companyCin: z.string().trim().max(120).nullable().optional(),
  registeredAddress: z.string().trim().max(300).nullable().optional(),
  grievanceOfficerName: z.string().trim().max(120).nullable().optional(),
  grievanceOfficerTitle: z.string().trim().max(120).nullable().optional(),
  grievanceOfficerEmail: z
    .string()
    .trim()
    .nullable()
    .refine((value) => !value || isValidEmail(value), {
      error: "That Grievance Officer email doesn't look right.",
    })
    .optional(),
  grievanceOfficerPhone: z.string().trim().max(120).nullable().optional(),
});

export const PATCH = defineAdminRoute(
  {
    permission: "settings:manage",
    body: bodySchema,
    emptyBodyMessage: "Nothing to update.",
  },
  async ({ staff, body }) => {
    if (body.siteMode === "PREORDERS") {
      const current = await getSiteSetting();
      if (current.siteMode !== "PREORDERS" && !(await canStartPreorderMode()))
        return NextResponse.json(
          {
            ok: false,
            error:
              "Set up a pre-order campaign first (Coupons and discounts, Pre-order tab), switched on and not yet over. Then turn on pre-orders.",
          },
          { status: 400 },
        );
    }
    const setting = await updateSiteSetting(body, {
      staffUserId: staff.staffUserId,
    });
    await triggerCatalogRevalidate("site-setting");
    return NextResponse.json({ ok: true, setting });
  },
);
