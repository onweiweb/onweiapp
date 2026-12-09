"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AdminCard,
  AdminInput,
  Field,
  FormBar,
  useConfirm,
  useToast,
} from "../_components/ui";

export interface CodSettingsValues {
  codEnabled: boolean;
  /** Rupees. */
  codFee: number;
  codMinOrder: number | null;
  codMaxOrder: number | null;
}

const numberOrNull = (value: string) =>
  value.trim() === "" ? null : Number(value);

/**
 * The one switch for cash on delivery. Off: checkout shows online payment
 * only and the server refuses cash on delivery orders. Orders already placed
 * with cash on delivery are not affected.
 */
export function CodSettingsForm({
  initial,
  canManage,
}: {
  initial: CodSettingsValues;
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [values, setValues] = useState(initial);
  const [baseline, setBaseline] = useState(JSON.stringify(initial));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(values) !== baseline;
  const disabled = !canManage;
  const wasOn = (JSON.parse(baseline) as CodSettingsValues).codEnabled;

  function set<K extends keyof CodSettingsValues>(
    key: K,
    value: CodSettingsValues[K],
  ) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (values.codEnabled !== wasOn) {
      const ok = await confirm(
        values.codEnabled
          ? {
              title: "Offer cash on delivery?",
              message:
                "Customers will see cash on delivery at checkout straight away, within the order limits below.",
              confirmLabel: "Turn it on",
            }
          : {
              title: "Stop offering cash on delivery?",
              message:
                "Checkout will show online payment only, straight away. Orders already placed with cash on delivery carry on as normal.",
              confirmLabel: "Turn it off",
            },
      );
      if (!ok) return;
    }
    setSaving(true);
    setError(null);
    const response = await fetch("/api/settings/cod", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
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
    toast(
      values.codEnabled
        ? "Cash on delivery is on."
        : "Cash on delivery is off. Checkout shows online payment only.",
      "success",
    );
    router.refresh();
  }

  return (
    <form onSubmit={save}>
      <AdminCard className="flex flex-col gap-4">
        <FormBar
          title="Cash on delivery"
          description={
            canManage
              ? "Turn it on or off for the whole shop. Changes show at checkout straight away."
              : "Ask someone who can manage settings to change this."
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
            checked={values.codEnabled}
            onChange={(e) => set("codEnabled", e.target.checked)}
          />
          Offer cash on delivery at checkout
        </label>
        <p className="text-sm text-onwei-blue/70">
          {values.codEnabled
            ? "Customers can choose to pay in cash or UPI when the parcel arrives. Pre-orders are always paid online."
            : "Off: customers only see online payment. Past cash on delivery orders and payouts still show below."}
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Cash on delivery fee (₹)" hint="0 for no fee.">
            <AdminInput
              type="number"
              min={0}
              disabled={disabled || !values.codEnabled}
              value={values.codFee}
              onChange={(e) => set("codFee", Number(e.target.value))}
            />
          </Field>
          <Field label="Smallest order (₹)" hint="Leave empty for no minimum.">
            <AdminInput
              type="number"
              min={0}
              disabled={disabled || !values.codEnabled}
              value={values.codMinOrder ?? ""}
              onChange={(e) => set("codMinOrder", numberOrNull(e.target.value))}
            />
          </Field>
          <Field label="Largest order (₹)" hint="Leave empty for no maximum.">
            <AdminInput
              type="number"
              min={0}
              disabled={disabled || !values.codEnabled}
              value={values.codMaxOrder ?? ""}
              onChange={(e) => set("codMaxOrder", numberOrNull(e.target.value))}
            />
          </Field>
        </div>
      </AdminCard>
    </form>
  );
}
