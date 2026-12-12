"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminCard, FormBar, useToast } from "./ui";

interface Values {
  email: boolean;
  sms: boolean;
  whatsapp: boolean;
}

const WAYS: Array<{ key: keyof Values; label: string; hint: string }> = [
  {
    key: "email",
    label: "Codes by email",
    hint: "Shoppers who type their email get the code by email.",
  },
  {
    key: "whatsapp",
    label: "Codes on WhatsApp",
    hint: "Turn off if WhatsApp messages are failing (for example a spam limit from Meta). Phone sign-ins then go by SMS.",
  },
  {
    key: "sms",
    label: "Codes by SMS",
    hint: "Also the backup: when a WhatsApp code doesn't go through, the same code is sent by SMS.",
  },
];

/** Settings > Sign-in codes: which ways shoppers can get a sign-in code. */
export function SignInCodesForm({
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
  const noneOn = !values.email && !values.sms && !values.whatsapp;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (noneOn) {
      toast("Keep at least one way on, or nobody can sign in.", "error");
      return;
    }
    setSaving(true);
    const response = await fetch("/api/settings/sign-in-codes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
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
    toast("Saved. The site uses it within a few seconds.", "success");
    router.refresh();
  }

  return (
    <AdminCard>
      <form onSubmit={save} className="flex flex-col gap-4">
        <FormBar
          title="Sign-in codes"
          description="Turn a way off if it is failing. Shoppers only see the ways that are on. With both phone ways off, people with a mobile number or Insider ID are asked to sign in with their email."
          dirty={dirty}
          saving={saving}
          canSave={canManage && !noneOn}
        />
        {WAYS.map((way) => (
          <div key={way.key} className="flex flex-col gap-1.5">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={values[way.key]}
                onChange={(e) =>
                  setValues((v) => ({ ...v, [way.key]: e.target.checked }))
                }
                disabled={!canManage || saving}
              />
              {way.label}
            </label>
            <p className="text-xs text-onwei-blue/70">{way.hint}</p>
          </div>
        ))}
        {noneOn ? (
          <p role="alert" className="text-sm text-onwei-black">
            Keep at least one way on, or nobody can sign in or check out.
          </p>
        ) : null}
      </form>
    </AdminCard>
  );
}
