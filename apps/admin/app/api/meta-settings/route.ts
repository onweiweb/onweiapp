import {
  META_DOMAIN_CODE,
  META_TEST_CODE,
  saveMetaSettings,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../_lib/defineAdminRoute";
import { triggerCatalogRevalidate } from "../_lib/triggerCatalogRevalidate";

// Meta tracking > Test mode and domain verification codes (2026-12-16).
// Saving pings the storefront so the domain tag shows on the next page build.
const optionalCode = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/^.*content="([^"]+)".*$/s, "$1").trim())
    .refine((v) => v === "" || pattern.test(v), message)
    .transform((v) => (v === "" ? null : v));

const bodySchema = z.object({
  testEventCode: optionalCode(
    META_TEST_CODE,
    "That doesn't look like Meta's test code. It starts with TEST, like TEST12345.",
  ),
  domainVerification: optionalCode(
    META_DOMAIN_CODE,
    "That doesn't look like Meta's domain code. Paste the code (letters and numbers) or the whole meta tag.",
  ),
});

export const PATCH = defineAdminRoute(
  { permission: "settings:manage", body: bodySchema },
  async ({ staff, body }) => {
    await saveMetaSettings(body, staff.staffUserId);
    await triggerCatalogRevalidate("site-setting");
    return NextResponse.json({ ok: true });
  },
);
