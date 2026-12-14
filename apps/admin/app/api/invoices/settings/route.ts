import { InvoiceSettingsError, updateInvoiceSettings } from "@onwei/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { defineAdminRoute } from "../../_lib/defineAdminRoute";

const text = (max: number) => z.string().max(max).nullable();

const bodySchema = z.object({
  enabled: z.boolean(),
  gstin: text(20),
  legalName: text(200),
  address: text(500),
  prefix: z.string().max(10),
  creditPrefix: z.string().max(10),
  defaultHsn: z
    .string()
    .regex(/^(\d{4,8})?$/, "The default HSN code is 4 to 8 digits.")
    .nullable(),
  defaultGstRate: z
    .number({ error: "Pick a default GST rate." })
    .min(0)
    .max(40)
    .nullable(),
  trigger: z.enum(["DELIVERED", "PAID", "MANUAL"], {
    error: "Pick when invoices are made.",
  }),
  emailInvoice: z.boolean(),
  startFrom: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Pick a start date.")
    .nullable(),
  footerNote: text(500),
  signatory: text(120),
});

// Business details and rules for invoices (Invoices > Settings).
export const PATCH = defineAdminRoute(
  { permission: "invoice:manage", body: bodySchema },
  async ({ staff, body }) => {
    try {
      await updateInvoiceSettings(
        { ...body, startFrom: body.startFrom || null },
        { staffUserId: staff.staffUserId },
      );
      return NextResponse.json({ ok: true });
    } catch (error) {
      if (error instanceof InvoiceSettingsError)
        return NextResponse.json(
          { ok: false, error: error.message },
          { status: 400 },
        );
      throw error;
    }
  },
);
