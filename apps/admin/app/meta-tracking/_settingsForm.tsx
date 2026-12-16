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

interface Values {
  testEventCode: string;
  domainVerification: string;
}

/** Meta tracking: the test code and the domain verification code. */
export function MetaSettingsForm({
  initial,
  canManage,
  siteUrl,
}: {
  initial: Values;
  canManage: boolean;
  siteUrl: string;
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
    const response = await fetch("/api/meta-settings", {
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
    toast("Saved.", "success");
    router.refresh();
  }

  return (
    <AdminCard>
      <form onSubmit={save} className="flex flex-col gap-5">
        <FormBar
          title="Test mode and domain"
          description="Codes from Meta. Leave a box empty to turn that part off."
          dirty={dirty}
          saving={saving}
          canSave={canManage}
        />
        <Field
          label="Test code"
          hint={
            <>
              In Meta Events Manager, open Test events and copy the code (it
              starts with TEST). Save it here, then open{" "}
              <a
                className="underline"
                href={`${siteUrl}/?meta_test=on`}
                target="_blank"
                rel="noreferrer"
              >
                {siteUrl.replace(/^https?:\/\//, "")}/?meta_test=on
              </a>{" "}
              on the phone or computer you test with. Only that browser&apos;s
              events go to Test events (for a day), never real shoppers&apos;.
              Open{" "}
              <a
                className="underline"
                href={`${siteUrl}/?meta_test=off`}
                target="_blank"
                rel="noreferrer"
              >
                ?meta_test=off
              </a>{" "}
              to stop early. Test events don&apos;t count in ads reports.
            </>
          }
        >
          <AdminInput
            value={values.testEventCode}
            onChange={(e) =>
              setValues((v) => ({ ...v, testEventCode: e.target.value }))
            }
            placeholder="TEST12345"
            disabled={!canManage || saving}
            className="max-w-xs uppercase"
          />
        </Field>
        <Field
          label="Domain verification code"
          hint="In Meta Business settings, Brand safety, Domains, add onwei.in and pick the meta tag option. Paste the code (or the whole tag) here, save, wait a minute, then press Verify in Meta."
        >
          <AdminInput
            value={values.domainVerification}
            onChange={(e) =>
              setValues((v) => ({ ...v, domainVerification: e.target.value }))
            }
            placeholder="abc123def456..."
            disabled={!canManage || saving}
            className="max-w-md"
          />
        </Field>
      </form>
    </AdminCard>
  );
}
