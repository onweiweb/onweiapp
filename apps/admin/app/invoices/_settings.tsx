"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AdminCard,
  AdminInput,
  AdminSelect,
  AdminTextarea,
  Field,
  FormBar,
  useConfirm,
  useToast,
} from "../_components/ui";

export interface InvoiceSettingsValues {
  enabled: boolean;
  gstin: string;
  legalName: string;
  address: string;
  prefix: string;
  creditPrefix: string;
  defaultHsn: string;
  /** "" for none. */
  defaultGstRate: string;
  trigger: "DELIVERED" | "PAID" | "MANUAL";
  emailInvoice: boolean;
  startFrom: string;
  footerNote: string;
  signatory: string;
}

const GST_RATES = ["", "0", "5", "12", "18", "28"];
const orNull = (value: string) => (value.trim() === "" ? null : value.trim());

/** Business details printed on invoices, and when invoices are made. */
export function InvoiceSettingsForm({
  initial,
  canManage,
  stateName,
}: {
  initial: InvoiceSettingsValues;
  canManage: boolean;
  stateName: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [values, setValues] = useState(initial);
  const [baseline, setBaseline] = useState(JSON.stringify(initial));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(values) !== baseline;
  const wasOn = (JSON.parse(baseline) as InvoiceSettingsValues).enabled;
  const disabled = !canManage;

  function set<K extends keyof InvoiceSettingsValues>(
    key: K,
    value: InvoiceSettingsValues[K],
  ) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (values.enabled && !wasOn) {
      const ok = await confirm({
        title: "Start making invoices?",
        message: values.startFrom
          ? `Orders from ${values.startFrom} that have reached the trigger get invoices with numbers from the series, and customers get them by email if that's ticked. Issued invoices can't be deleted.`
          : "Orders from today onwards get invoices with numbers from the series, and customers get them by email if that's ticked. Issued invoices can't be deleted.",
        confirmLabel: "Turn on",
      });
      if (!ok) return;
    }
    setSaving(true);
    setError(null);
    const response = await fetch("/api/invoices/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        enabled: values.enabled,
        gstin: orNull(values.gstin),
        legalName: orNull(values.legalName),
        address: orNull(values.address),
        prefix: values.prefix,
        creditPrefix: values.creditPrefix,
        defaultHsn: orNull(values.defaultHsn),
        defaultGstRate:
          values.defaultGstRate === "" ? null : Number(values.defaultGstRate),
        trigger: values.trigger,
        emailInvoice: values.emailInvoice,
        startFrom: orNull(values.startFrom),
        footerNote: orNull(values.footerNote),
        signatory: orNull(values.signatory),
      }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok: boolean;
      error?: string;
    } | null;
    setSaving(false);
    if (!data?.ok) {
      setError(data?.error ?? "That didn't save. Try again.");
      return;
    }
    setBaseline(JSON.stringify(values));
    toast("Invoice settings saved.", "success");
    router.refresh();
  }

  return (
    <form onSubmit={save}>
      <AdminCard className="flex flex-col gap-5">
        <FormBar
          title="Invoice settings"
          description={
            canManage
              ? "Printed on every new invoice. Invoices already issued keep the details they were made with."
              : "Ask someone who can manage invoices to change these."
          }
          dirty={dirty}
          saving={saving}
          canSave={canManage}
        />
        {error ? (
          <p role="alert" className="text-sm text-onwei-black">
            {error}
          </p>
        ) : null}

        <label className="flex items-center gap-2 text-sm font-semibold text-onwei-blue">
          <input
            type="checkbox"
            disabled={disabled}
            checked={values.enabled}
            onChange={(e) => set("enabled", e.target.checked)}
          />
          Make invoices for orders
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Business GSTIN"
            hint={
              stateName
                ? `15 characters. Registered in ${stateName}: orders to ${stateName} get CGST + SGST, other states get IGST.`
                : "15 characters, like 36ABCDE1234F1Z5. The first two digits tell us your state."
            }
          >
            <AdminInput
              disabled={disabled}
              value={values.gstin}
              maxLength={20}
              onChange={(e) => set("gstin", e.target.value.toUpperCase())}
            />
          </Field>
          <Field
            label="Business name on invoices"
            hint="Leave empty to use the company name from Settings."
          >
            <AdminInput
              disabled={disabled}
              value={values.legalName}
              onChange={(e) => set("legalName", e.target.value)}
            />
          </Field>
          <Field
            label="Address on invoices"
            hint="The address on your GST registration. Leave empty to use the registered address from Settings."
            className="md:col-span-2"
          >
            <AdminTextarea
              rows={2}
              disabled={disabled}
              value={values.address}
              onChange={(e) => set("address", e.target.value)}
            />
          </Field>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Field label="When are invoices made?">
            <AdminSelect
              disabled={disabled}
              value={values.trigger}
              onChange={(e) =>
                set(
                  "trigger",
                  e.target.value as InvoiceSettingsValues["trigger"],
                )
              }
            >
              <option value="DELIVERED">When the order is delivered</option>
              <option value="PAID">When the order is paid</option>
              <option value="MANUAL">Only when we press Issue invoice</option>
            </AdminSelect>
          </Field>
          <Field
            label="Start from"
            hint="Orders delivered (or paid) before this day don't get one automatically. You can still issue one by hand."
          >
            <AdminInput
              type="date"
              disabled={disabled}
              value={values.startFrom}
              onChange={(e) => set("startFrom", e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 self-center text-sm text-onwei-blue">
            <input
              type="checkbox"
              disabled={disabled}
              checked={values.emailInvoice}
              onChange={(e) => set("emailInvoice", e.target.checked)}
            />
            Email the invoice to the customer (attached to the delivered email)
          </label>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <Field
            label="Invoice number starts with"
            hint="Like ONW/2627/00001. Restarts at 1 every April."
          >
            <AdminInput
              disabled={disabled}
              value={values.prefix}
              maxLength={6}
              onChange={(e) => set("prefix", e.target.value.toUpperCase())}
            />
          </Field>
          <Field label="Credit note number starts with">
            <AdminInput
              disabled={disabled}
              value={values.creditPrefix}
              maxLength={6}
              onChange={(e) =>
                set("creditPrefix", e.target.value.toUpperCase())
              }
            />
          </Field>
          <Field
            label="Default HSN code"
            hint="For a product with no HSN code of its own."
          >
            <AdminInput
              disabled={disabled}
              inputMode="numeric"
              maxLength={8}
              value={values.defaultHsn}
              onChange={(e) =>
                set("defaultHsn", e.target.value.replace(/\D/g, ""))
              }
            />
          </Field>
          <Field
            label="Default GST rate"
            hint="For a product with no rate of its own."
          >
            <AdminSelect
              disabled={disabled}
              value={values.defaultGstRate}
              onChange={(e) => set("defaultGstRate", e.target.value)}
            >
              {GST_RATES.map((rate) => (
                <option key={rate} value={rate}>
                  {rate === "" ? "None" : `${rate}%`}
                </option>
              ))}
            </AdminSelect>
          </Field>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Note at the bottom"
            hint="Optional, like your returns line or bank details."
          >
            <AdminTextarea
              rows={2}
              disabled={disabled}
              value={values.footerNote}
              onChange={(e) => set("footerNote", e.target.value)}
            />
          </Field>
          <Field
            label="Signed by"
            hint="Optional name printed above Authorised signatory."
          >
            <AdminInput
              disabled={disabled}
              value={values.signatory}
              onChange={(e) => set("signatory", e.target.value)}
            />
          </Field>
        </div>
        <p className="text-sm text-onwei-blue/70">
          Delivery and cash on delivery fees are taxed at the same rate as the
          main item in the order. Press Preview above to see how an invoice will
          look with these settings.
        </p>
      </AdminCard>
    </form>
  );
}
