import { updateSiteSetting, youtubeVideoId } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../../_lib/triggerCatalogRevalidate";

// Homepage and Shop all content kept on the site settings row: the reviews
// number, the homepage "Designed to Move and Play" video and the Shop all
// video. Edited under Website content, so it
// needs content:manage, not settings:manage.

// Must be a YouTube video link (watch, youtu.be or Shorts).
const youtubeField = z
  .string()
  .trim()
  .nullable()
  .refine((value) => !value || youtubeVideoId(value) !== null, {
    error:
      "Paste a YouTube video link, like https://youtu.be/... or a Shorts link.",
  })
  .transform((value) => value || null)
  .optional();

const bodySchema = z.object({
  moversCount: z
    .number()
    .int({ error: "Use a whole number." })
    .min(1, { error: "Use a number above 0, or leave it empty." })
    .max(10_000_000)
    .nullable()
    .optional(),
  homeVideoDesktopUrl: youtubeField,
  homeVideoMobileUrl: youtubeField,
  collectionVideoDesktopUrl: youtubeField,
  collectionVideoMobileUrl: youtubeField,
  showFindYourWei: z.boolean().optional(),
});

export const PATCH = defineAdminRoute(
  {
    permission: "content:manage",
    body: bodySchema,
    emptyBodyMessage: "Nothing to update.",
  },
  async ({ staff, body }) => {
    await updateSiteSetting(body, { staffUserId: staff.staffUserId });
    await triggerCatalogRevalidate("site-setting");
    return NextResponse.json({ ok: true });
  },
);
