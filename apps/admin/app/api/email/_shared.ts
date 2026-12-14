import { EMAIL_GROUPS, EMAIL_KINDS } from "@onwei/core";
import { z } from "zod";
import { webUrl } from "../insiders/_lib/insiderMail";

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a full date.")
  .optional();

export const emailFilterSchema = z.object({
  group: z.enum(EMAIL_GROUPS),
  from: day,
  to: day,
  q: z.string().trim().max(100).optional(),
});

const key = z.string().trim().toLowerCase().min(3).max(320);

/** Everyone in a filter minus a few, or only the people ticked. */
export const emailSelectionSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("filter"),
    filter: emailFilterSchema,
    except: z.array(key).max(10_000).optional(),
  }),
  z.object({
    mode: z.literal("picked"),
    keys: z.array(key).min(1, "Tick at least one person.").max(10_000),
  }),
]);

export const emailKindSchema = z.enum(EMAIL_KINDS);

/** The uploaded HTML (already prepared) plus its subject lines. */
export const emailContentSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(1, "Add a subject line.")
    .max(200, "Keep the subject under 200 characters."),
  preheader: z.string().trim().max(250).default(""),
  html: z.string().min(1, "Upload the email first.").max(600_000),
  kind: emailKindSchema,
});

/** Links in the email point at the storefront; the secret signs unsubscribes. */
export function emailContext() {
  return { siteUrl: webUrl(), secret: process.env.INSIDER_LINK_SECRET };
}

export const NO_LINK_SECRET =
  "Unsubscribe links can't be made yet: INSIDER_LINK_SECRET is missing. Ask the developer to add it.";
