"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AdminCard,
  AdminInput,
  AdminTextarea,
  Field,
  FormBar,
  useToast,
} from "./ui";

interface Values {
  heading: string;
  /** One point per line. */
  points: string;
}

/** The trust strip shown on every product page. */
export function TrustStripForm({
  initial,
  canManage,
}: {
  initial: Values;
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(values) !== baseline;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const response = await fetch("/api/content/homepage-settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        trustHeading: values.heading.trim() || null,
        trustPoints: values.points
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean),
      }),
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
    setBaseline(JSON.stringify(values));
    toast("Saved. Product pages update within a minute.", "success");
    router.refresh();
  }

  const disabled = !canManage || saving;

  return (
    <AdminCard>
      <form onSubmit={save} className="flex flex-col gap-4">
        <FormBar
          title="Product page trust strip"
          description="Leave the points empty to hide the strip."
          dirty={dirty}
          saving={saving}
          canSave={canManage}
        />
        <Field label="Heading" hint="E.g. We did it the long wei.">
          <AdminInput
            value={values.heading}
            onChange={(e) =>
              setValues((v) => ({ ...v, heading: e.target.value }))
            }
            maxLength={80}
            disabled={disabled}
          />
        </Field>
        <Field
          label="Points"
          hint="One point per line, up to 8. E.g. 25+ builds tested."
        >
          <AdminTextarea
            value={values.points}
            onChange={(e) =>
              setValues((v) => ({ ...v, points: e.target.value }))
            }
            rows={6}
            disabled={disabled}
          />
        </Field>
      </form>
    </AdminCard>
  );
}
