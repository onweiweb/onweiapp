"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AdminButton, useConfirm, useToast } from "../../_components/ui";
import { sendJson } from "./_shared";

/**
 * Top-right of Site text: look at the changes on the real site, then put
 * them live (or throw them away). Preview opens a new tab; "Phone view"
 * opens a phone-sized window.
 */
export function PublishBar({
  pending,
  previewPath,
  canManage,
}: {
  pending: number;
  previewPath: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<null | "preview" | "publish" | "discard">(
    null,
  );

  async function preview(phone: boolean) {
    // Open the window now (a click is needed for pop-ups), fill it after.
    const win = window.open(
      "about:blank",
      phone ? "onwei-preview-phone" : "_blank",
      phone ? "width=390,height=844" : undefined,
    );
    setBusy("preview");
    const result = await sendJson("/api/content/site-text/preview", "POST", {
      path: previewPath,
    });
    setBusy(null);
    if (!result.ok || !result.url) {
      win?.close();
      toast(result.error ?? "Preview didn't open. Try again.", "error");
      return;
    }
    if (win) win.location.href = result.url;
    else window.location.href = result.url;
  }

  async function publish() {
    const ok = await confirm({
      title: `Publish ${pending} change${pending === 1 ? "" : "s"}?`,
      message:
        "Shoppers see the new words within a few seconds. You can go back to the previous version under History.",
      confirmLabel: "Publish",
    });
    if (!ok) return;
    setBusy("publish");
    const result = await sendJson("/api/content/site-text/publish", "POST");
    setBusy(null);
    if (!result.ok) {
      toast(result.error ?? "That didn't publish. Try again.", "error");
      return;
    }
    toast("Published. The site updates in a few seconds.", "success");
    router.refresh();
  }

  async function discard() {
    const ok = await confirm({
      title: "Throw away the unpublished changes?",
      message:
        "Every saved change that isn't live yet goes. What shoppers see now stays as it is.",
      confirmLabel: "Throw away",
    });
    if (!ok) return;
    setBusy("discard");
    const result = await sendJson("/api/content/site-text/discard", "POST");
    setBusy(null);
    if (!result.ok) {
      toast(result.error ?? "That didn't work. Try again.", "error");
      return;
    }
    toast("Unpublished changes thrown away.", "success");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <AdminButton
        type="button"
        variant="secondary"
        onClick={() => void preview(false)}
        disabled={busy !== null}
      >
        Preview
      </AdminButton>
      <AdminButton
        type="button"
        variant="secondary"
        onClick={() => void preview(true)}
        disabled={busy !== null}
      >
        Phone view
      </AdminButton>
      {canManage && pending > 0 ? (
        <AdminButton
          type="button"
          variant="secondary"
          onClick={() => void discard()}
          disabled={busy !== null}
        >
          Throw away changes
        </AdminButton>
      ) : null}
      {canManage ? (
        <AdminButton
          type="button"
          onClick={() => void publish()}
          disabled={busy !== null || pending === 0}
        >
          {busy === "publish"
            ? "Publishing..."
            : pending > 0
              ? `Publish changes (${pending})`
              : "Nothing to publish"}
        </AdminButton>
      ) : null}
    </div>
  );
}
