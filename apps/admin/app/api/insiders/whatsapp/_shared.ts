import {
  CAMPAIGN_FILL_KINDS,
  CONTACT_GROUPS,
  listGupshupTemplates,
  type GupshupTemplateSummary,
} from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { GUPSHUP_LIST_ERRORS } from "../../../whatsapp/_gupshup";
import { webUrl } from "../_lib/insiderMail";

export const fillSchema = z
  .array(
    z.object({
      kind: z.enum(CAMPAIGN_FILL_KINDS),
      text: z.string().max(1000).optional(),
    }),
  )
  .max(20);

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a full date.")
  .optional();

export const contactFilterSchema = z.object({
  group: z.enum(CONTACT_GROUPS),
  from: day,
  to: day,
  q: z.string().trim().max(100).optional(),
});

const phoneKey = z.string().min(8).max(20);

/** Everyone in a filter minus a few, or only the people ticked. */
export const selectionSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("filter"),
    filter: contactFilterSchema,
    except: z.array(phoneKey).max(5000).optional(),
  }),
  z.object({
    mode: z.literal("picked"),
    keys: z.array(phoneKey).min(1, "Tick at least one person.").max(5000),
  }),
]);

/** Values for the blanks (address links need the Insider link secret). */
export function fillContext() {
  return { siteUrl: webUrl(), secret: process.env.INSIDER_LINK_SECRET };
}

export const headerImageSchema = z
  .string()
  .trim()
  .url()
  .startsWith("https://")
  .max(1000)
  .nullable()
  .default(null);

/** Templates staff can send from Insiders: approved utility or marketing. */
export function sendable(template: GupshupTemplateSummary): boolean {
  return (
    template.status === "APPROVED" &&
    (template.category === "UTILITY" || template.category === "MARKETING")
  );
}

/**
 * Reads one template fresh from Gupshup, so a send always uses what Gupshup
 * has now (not what the page loaded earlier).
 */
export async function loadTemplate(
  id: string,
): Promise<
  | { ok: true; template: GupshupTemplateSummary }
  | { ok: false; response: Response }
> {
  const result = await listGupshupTemplates();
  if (!result.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: GUPSHUP_LIST_ERRORS[result.reason] },
        { status: result.reason === "UNAVAILABLE" ? 502 : 400 },
      ),
    };
  }
  const template = result.templates.find((t) => t.id === id);
  if (!template) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: "That template isn't in Gupshup any more. Pick another one.",
        },
        { status: 404 },
      ),
    };
  }
  return { ok: true, template };
}
