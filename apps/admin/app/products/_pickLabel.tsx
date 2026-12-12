"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AdminCard,
  AdminInput,
  Field,
  FormBar,
  useToast,
} from "../_components/ui";

/** The words on the pill shown on picked products. */
export function PickLabelForm({
  initial,
  canManage,
}: {
  initial: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [label, setLabel] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [saving, setSaving] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const response = await fetch("/api/products/pick-label", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
    } | null;
    setSaving(false);
    if (!data?.ok) {
      toast(data?.error ?? "That didn't save. Try again.", "error");
      return;
    }
    setBaseline(label.trim());
    setLabel(label.trim());
    toast("Saved. The shop shows it within a minute.", "success");
    router.refresh();
  }

  return (
    <AdminCard>
      <form onSubmit={save} className="flex flex-col gap-4">
        <FormBar
          title="Pill on picked products"
          description="Tick a product's box below to show this pill in the corner of its photo, on product cards and the product page."
          dirty={label.trim() !== baseline}
          saving={saving}
          canSave={canManage}
        />
        <Field
          label="Words on the pill"
          hint="Short works best, for example “Onwei loves” or “Our pick”."
        >
          <AdminInput
            value={label}
            maxLength={24}
            onChange={(e) => setLabel(e.target.value)}
            disabled={!canManage || saving}
          />
        </Field>
      </form>
    </AdminCard>
  );
}
