import { prisma, Prisma, type InvoiceTrigger } from "@onwei/database";
import { writeAuditLog } from "../admin/auditLog";
import type { AuditActor } from "../admin/types";
import { cleanGstin, gstStateName, stateCodeFromGstin } from "./gstStates";
import { cleanInvoicePrefix } from "./invoiceNumber";

const SINGLETON_ID = "singleton";

export interface InvoiceSettings {
  enabled: boolean;
  gstin: string | null;
  /** From the GSTIN's first two digits. */
  stateCode: string | null;
  stateName: string | null;
  legalName: string | null;
  address: string | null;
  prefix: string;
  creditPrefix: string;
  defaultHsn: string | null;
  defaultGstRate: number | null;
  trigger: InvoiceTrigger;
  emailInvoice: boolean;
  startFrom: Date | null;
  footerNote: string | null;
  signatory: string | null;
}

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  enabled: false,
  gstin: null,
  stateCode: null,
  stateName: null,
  legalName: null,
  address: null,
  prefix: "ONW",
  creditPrefix: "ONWCN",
  defaultHsn: null,
  defaultGstRate: null,
  trigger: "DELIVERED",
  emailInvoice: true,
  startFrom: null,
  footerNote: null,
  signatory: null,
};

/** The settings row, or the defaults when nobody has saved one yet. */
export async function getInvoiceSettings(): Promise<InvoiceSettings> {
  const row = await prisma.invoiceSetting.findUnique({
    where: { id: SINGLETON_ID },
  });
  if (!row) return DEFAULT_INVOICE_SETTINGS;
  const gstin = cleanGstin(row.gstin);
  const stateCode = stateCodeFromGstin(gstin);
  return {
    enabled: row.enabled,
    gstin,
    stateCode,
    stateName: gstStateName(stateCode),
    legalName: row.legalName,
    address: row.address,
    prefix: cleanInvoicePrefix(row.prefix, "ONW"),
    creditPrefix: cleanInvoicePrefix(row.creditPrefix, "ONWCN"),
    defaultHsn: row.defaultHsn,
    defaultGstRate:
      row.defaultGstRate === null ? null : Number(row.defaultGstRate),
    trigger: row.trigger,
    emailInvoice: row.emailInvoice,
    startFrom: row.startFrom,
    footerNote: row.footerNote,
    signatory: row.signatory,
  };
}

/** Why invoices can't be issued right now, in plain words, or null when ready. */
export function invoiceBlocker(settings: InvoiceSettings): string | null {
  if (!settings.gstin)
    return "Add the business GSTIN in Invoices settings first.";
  return null;
}

export interface InvoiceSettingsInput {
  enabled: boolean;
  gstin: string | null;
  legalName: string | null;
  address: string | null;
  prefix: string;
  creditPrefix: string;
  defaultHsn: string | null;
  defaultGstRate: number | null;
  trigger: InvoiceTrigger;
  emailInvoice: boolean;
  /** YYYY-MM-DD (IST) or null. */
  startFrom: string | null;
  footerNote: string | null;
  signatory: string | null;
}

export class InvoiceSettingsError extends Error {}

const blank = (value: string | null | undefined) => {
  const clean = (value ?? "").trim();
  return clean ? clean : null;
};

export async function updateInvoiceSettings(
  input: InvoiceSettingsInput,
  actor: AuditActor,
): Promise<void> {
  const gstinTyped = blank(input.gstin);
  const gstin = cleanGstin(gstinTyped);
  if (gstinTyped && !gstin)
    throw new InvoiceSettingsError(
      "That GSTIN doesn't look right. It has 15 characters, like 36ABCDE1234F1Z5.",
    );
  if (input.enabled && !gstin)
    throw new InvoiceSettingsError("Add the GSTIN before turning invoices on.");
  const before = await prisma.invoiceSetting.findUnique({
    where: { id: SINGLETON_ID },
  });
  // Turning invoices on for the first time with no start date: start today,
  // so orders from before launch aren't invoiced all at once.
  const startFrom = input.startFrom
    ? new Date(`${input.startFrom}T00:00:00+05:30`)
    : input.enabled && !before?.enabled
      ? new Date()
      : (before?.startFrom ?? null);
  const data = {
    enabled: input.enabled,
    gstin,
    legalName: blank(input.legalName),
    address: blank(input.address),
    prefix: cleanInvoicePrefix(input.prefix, "ONW"),
    creditPrefix: cleanInvoicePrefix(input.creditPrefix, "ONWCN"),
    defaultHsn: blank(input.defaultHsn),
    defaultGstRate:
      input.defaultGstRate === null
        ? null
        : new Prisma.Decimal(input.defaultGstRate),
    trigger: input.trigger,
    emailInvoice: input.emailInvoice,
    startFrom,
    footerNote: blank(input.footerNote),
    signatory: blank(input.signatory),
    updatedByStaffId: actor.staffUserId,
  };
  await prisma.$transaction(async (tx) => {
    if (before)
      await tx.invoiceSetting.update({ where: { id: SINGLETON_ID }, data });
    else
      await tx.invoiceSetting.create({ data: { id: SINGLETON_ID, ...data } });
    await writeAuditLog(
      {
        staffUserId: actor.staffUserId,
        action: "invoiceSetting.update",
        entityType: "InvoiceSetting",
        entityId: SINGLETON_ID,
        beforeState: before
          ? {
              enabled: before.enabled,
              gstin: before.gstin,
              trigger: before.trigger,
              prefix: before.prefix,
            }
          : null,
        afterState: {
          enabled: data.enabled,
          gstin,
          trigger: data.trigger,
          prefix: data.prefix,
        },
      },
      tx,
    );
  });
}
