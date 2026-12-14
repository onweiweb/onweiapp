"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AdminBadge,
  AdminCard,
  AdminInput,
  AdminSelect,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  EmptyState,
  FormBar,
  useToast,
} from "../_components/ui";

interface Row {
  id: string;
  name: string;
  category: string | null;
  giftOnly: boolean;
  status: string;
  hsnCode: string;
  gstRate: number | null;
}

const GST_RATES = ["", "0", "5", "12", "18", "28"];

/** HSN code and GST rate of every product in one table, saved together. */
export function ProductTaxForm({
  rows,
  canSave,
}: {
  rows: Row[];
  canSave: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState(rows);
  const [baseline, setBaseline] = useState(JSON.stringify(rows));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(values) !== baseline;

  function update(id: string, patch: Partial<Row>) {
    setValues((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const response = await fetch("/api/invoices/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rows: values.map((r) => ({
          id: r.id,
          hsnCode: r.hsnCode.trim() || null,
          gstRate: r.gstRate,
        })),
      }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok: boolean;
      error?: string;
      saved?: number;
    } | null;
    setSaving(false);
    if (!data?.ok) {
      setError(data?.error ?? "That didn't save. Try again.");
      return;
    }
    setBaseline(JSON.stringify(values));
    toast(
      `Saved ${data.saved ?? 0} product${data.saved === 1 ? "" : "s"}.`,
      "success",
    );
    router.refresh();
  }

  if (rows.length === 0)
    return (
      <EmptyState
        title="No products yet"
        description="Products you add show up here."
      />
    );

  return (
    <form onSubmit={save}>
      <AdminCard className="flex flex-col gap-4">
        <FormBar
          title="HSN code and GST rate per product"
          description={
            canSave
              ? "Prices on the site include GST. These decide the GST shown on invoices for new orders (orders already placed keep the rate they were placed with). Your accountant can confirm the codes."
              : "Ask someone who can edit products to change these."
          }
          dirty={dirty}
          saving={saving}
          canSave={canSave}
        />
        {error ? (
          <p role="alert" className="text-sm text-onwei-black">
            {error}
          </p>
        ) : null}
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Product</AdminTableHeaderCell>
            <AdminTableHeaderCell>Category</AdminTableHeaderCell>
            <AdminTableHeaderCell>HSN code</AdminTableHeaderCell>
            <AdminTableHeaderCell>GST rate</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {values.map((r) => (
              <AdminTableRow key={r.id}>
                <AdminTableCell>
                  <Link className="underline" href={`/products/${r.id}`}>
                    {r.name}
                  </Link>{" "}
                  {r.giftOnly ? (
                    <AdminBadge tone="active">Gift</AdminBadge>
                  ) : null}
                  {r.status !== "ACTIVE" ? (
                    <span className="ml-1 text-xs text-onwei-blue/60">
                      ({r.status.toLowerCase()})
                    </span>
                  ) : null}
                </AdminTableCell>
                <AdminTableCell>{r.category ?? "None"}</AdminTableCell>
                <AdminTableCell>
                  <AdminInput
                    aria-label={`HSN code for ${r.name}`}
                    disabled={!canSave}
                    inputMode="numeric"
                    maxLength={8}
                    placeholder="4 to 8 digits"
                    value={r.hsnCode}
                    onChange={(e) =>
                      update(r.id, {
                        hsnCode: e.target.value.replace(/\D/g, ""),
                      })
                    }
                  />
                </AdminTableCell>
                <AdminTableCell>
                  <AdminSelect
                    aria-label={`GST rate for ${r.name}`}
                    disabled={!canSave}
                    value={r.gstRate === null ? "" : String(r.gstRate)}
                    onChange={(e) =>
                      update(r.id, {
                        gstRate:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                  >
                    {GST_RATES.map((rate) => (
                      <option key={rate} value={rate}>
                        {rate === "" ? "Not set" : `${rate}%`}
                      </option>
                    ))}
                    {r.gstRate !== null &&
                    !GST_RATES.includes(String(r.gstRate)) ? (
                      <option value={String(r.gstRate)}>{r.gstRate}%</option>
                    ) : null}
                  </AdminSelect>
                </AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      </AdminCard>
    </form>
  );
}
