"use client";

import { EMAIL_SEND_BATCH } from "@onwei/core/email-shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminButton, useConfirm, useToast } from "../_components/ui";

/** "Send again to the ones that failed" on a sent email. */
export function RetryFailed({
  campaignId,
  failed,
}: {
  campaignId: string;
  failed: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);

  async function post(url: string, body?: unknown) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).catch(() => null);
    return ((await response?.json().catch(() => null)) ?? { ok: false }) as {
      ok: boolean;
      error?: string;
      keys?: string[];
      sent?: number;
      failed?: number;
    };
  }

  async function retry() {
    const ok = await confirm({
      title: `Send again to ${failed} ${failed === 1 ? "person" : "people"}?`,
      message:
        "Only the ones that failed. Each is checked again, so anyone who unsubscribed since is left out.",
      confirmLabel: "Send again",
    });
    if (!ok) return;
    setBusy("Starting...");
    const released = await post(`/api/email/campaigns/${campaignId}/retry`);
    if (!released.ok || !released.keys) {
      setBusy(null);
      toast(released.error ?? "Couldn't start. Try again.", "error");
      return;
    }
    const keys = released.keys;
    let sent = 0;
    let stillFailed = 0;
    for (let i = 0; i < keys.length; i += EMAIL_SEND_BATCH) {
      setBusy(`Sending ${i} of ${keys.length}...`);
      const result = await post(`/api/email/campaigns/${campaignId}/send`, {
        keys: keys.slice(i, i + EMAIL_SEND_BATCH),
      });
      sent += result.sent ?? 0;
      stillFailed += result.ok
        ? (result.failed ?? 0)
        : keys.slice(i, i + EMAIL_SEND_BATCH).length;
    }
    setBusy(null);
    toast(
      `Sent ${sent}${stillFailed ? `, ${stillFailed} failed again` : ""}.`,
      stillFailed ? "error" : "success",
    );
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <AdminButton onClick={retry} disabled={Boolean(busy)}>
        Send again to the {failed} that failed
      </AdminButton>
      {busy ? <span className="text-sm text-onwei-blue/70">{busy}</span> : null}
    </div>
  );
}
