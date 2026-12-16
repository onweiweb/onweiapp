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
  codPreorderEnabled: boolean;
  partCodEnabled: boolean;
  partCodPreorderEnabled: boolean;
  /** Rupees. */
  partCodAdvance: number;
  partCodFee: number;
}

const numberOrNull = (value: string) =>
  value.trim() === "" ? null : Number(value);

type Switch =
  | "codEnabled"
  | "codPreorderEnabled"
  | "partCodEnabled"
  | "partCodPreorderEnabled";

const SWITCH_NAMES: Record<Switch, string> = {
  codEnabled: "cash on delivery for normal orders",
  codPreorderEnabled: "cash on delivery for pre-orders",
  partCodEnabled: "part payment for normal orders",
  partCodPreorderEnabled: "part payment for pre-orders",
};

/**
 * The switches for paying in cash: full cash on delivery, and part payment
 * (a small advance online, the rest in cash at the door). Each is on or off
 * for normal orders and for pre-orders. Off: checkout doesn't show it and
 * the server refuses it. Orders already placed are not affected.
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
  const before = JSON.parse(baseline) as CodSettingsValues;
  const codOn = values.codEnabled || values.codPreorderEnabled;
  const partOn = values.partCodEnabled || values.partCodPreorderEnabled;

  function set<K extends keyof CodSettingsValues>(
    key: K,
    value: CodSettingsValues[K],
  ) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const changed = (Object.keys(SWITCH_NAMES) as Switch[]).filter(
      (key) => values[key] !== before[key],
    );
    if (changed.length > 0) {
      const turnedOn = changed.filter((key) => values[key]);
      const turnedOff = changed.filter((key) => !values[key]);
      const lines = [
        turnedOn.length
          ? `Turning on: ${turnedOn.map((k) => SWITCH_NAMES[k]).join(", ")}. Customers see it at checkout straight away.`
          : "",
        turnedOff.length
          ? `Turning off: ${turnedOff.map((k) => SWITCH_NAMES[k]).join(", ")}. Orders already placed carry on as normal.`
          : "",
      ].filter(Boolean);
      const ok = await confirm({
        title: "Change how customers can pay?",
        message: lines.join(" "),
        confirmLabel: "Save",
      });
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
    toast("Saved. Checkout shows the change straight away.", "success");
    router.refresh();
  }

  const box = (key: Switch, label: string) => (
    <label className="flex items-center gap-2 text-sm font-semibold text-onwei-blue">
      <input
        type="checkbox"
        disabled={disabled}
        checked={values[key]}
        onChange={(e) => set(key, e.target.checked)}
      />
      {label}
    </label>
  );

  return (
    <form onSubmit={save}>
      <AdminCard className="flex flex-col gap-6">
        <FormBar
          title="Paying in cash"
          description={
            canManage
              ? "Choose which cash options customers see at checkout. Changes show straight away."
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

        <section className="flex flex-col gap-3">
          <h3 className="font-semibold text-onwei-blue">
            Cash on delivery (pay everything at the door)
          </h3>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {box("codEnabled", "Normal orders")}
            {box("codPreorderEnabled", "Pre-orders")}
          </div>
          <Field
            label="Cash on delivery fee (₹)"
            hint="Added to the order. 0 for no fee."
          >
            <AdminInput
              type="number"
              min={0}
              disabled={disabled || !codOn}
              value={values.codFee}
              onChange={(e) => set("codFee", Number(e.target.value))}
            />
          </Field>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="font-semibold text-onwei-blue">
            Part payment (a small advance online, the rest at the door)
          </h3>
          <p className="text-sm text-onwei-blue/70">
            The customer pays the advance online to confirm the order. The
            courier collects the rest in cash or UPI. If the order is cancelled,
            the advance is refunded straight away. If the parcel is refused and
            comes back, the order is flagged so you can refund the advance.
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {box("partCodEnabled", "Normal orders")}
            {box("partCodPreorderEnabled", "Pre-orders")}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              label="Advance paid online (₹)"
              hint="The same for every order. Orders at or below this amount are paid fully online instead."
            >
              <AdminInput
                type="number"
                min={1}
                disabled={disabled || !partOn}
                value={values.partCodAdvance}
                onChange={(e) => set("partCodAdvance", Number(e.target.value))}
              />
            </Field>
            <Field
              label="Part payment fee (₹)"
              hint="Added to the amount paid at the door. 0 for no fee."
            >
              <AdminInput
                type="number"
                min={0}
                disabled={disabled || !partOn}
                value={values.partCodFee}
                onChange={(e) => set("partCodFee", Number(e.target.value))}
              />
            </Field>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="font-semibold text-onwei-blue">
            Order limits for both cash options
          </h3>
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              label="Smallest order (₹)"
              hint="Leave empty for no minimum."
            >
              <AdminInput
                type="number"
                min={0}
                disabled={disabled || !(codOn || partOn)}
                value={values.codMinOrder ?? ""}
                onChange={(e) =>
                  set("codMinOrder", numberOrNull(e.target.value))
                }
              />
            </Field>
            <Field label="Largest order (₹)" hint="Leave empty for no maximum.">
              <AdminInput
                type="number"
                min={0}
                disabled={disabled || !(codOn || partOn)}
                value={values.codMaxOrder ?? ""}
                onChange={(e) =>
                  set("codMaxOrder", numberOrNull(e.target.value))
                }
              />
            </Field>
          </div>
        </section>
      </AdminCard>
    </form>
  );
}
