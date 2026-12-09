"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AdminButton,
  AdminTextarea,
  Field,
  useToast,
} from "../../_components/ui";

type Status = "NEW" | "IN_REVIEW" | "APPROVED" | "DECLINED";

const NEXT: Record<Status, { to: Status; label: string }[]> = {
  NEW: [
    { to: "IN_REVIEW", label: "Start looking into it" },
    { to: "APPROVED", label: "Approve" },
    { to: "DECLINED", label: "Decline" },
  ],
  IN_REVIEW: [
    { to: "APPROVED", label: "Approve" },
    { to: "DECLINED", label: "Decline" },
  ],
  APPROVED: [{ to: "IN_REVIEW", label: "Reopen" }],
  DECLINED: [{ to: "IN_REVIEW", label: "Reopen" }],
};

/** Status buttons and a private note for one warranty claim. */
export function ClaimStatusControl({
  id,
  status,
  staffNote,
}: {
  id: string;
  status: Status;
  staffNote: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(staffNote ?? "");

  async function move(to: Status) {
    setBusy(true);
    const response = await fetch(`/api/warranty-claims/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: status, to, staffNote: note }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
    } | null;
    setBusy(false);
    if (!data?.ok)
      return toast(data?.error ?? "That didn't work. Try again.", "error");
    toast("Claim updated.", "success");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <Field
        label="Note for the team"
        hint="Only staff see this, e.g. what you decided and why. Saved when you change the status."
      >
        <AdminTextarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          maxLength={2000}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        {NEXT[status].map((option) => (
          <AdminButton
            key={option.to}
            type="button"
            variant={option.to === "DECLINED" ? "secondary" : "primary"}
            disabled={busy}
            onClick={() => void move(option.to)}
          >
            {option.label}
          </AdminButton>
        ))}
      </div>
    </div>
  );
}
