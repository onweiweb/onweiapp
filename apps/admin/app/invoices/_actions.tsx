"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminButton, AdminInput, useToast } from "../_components/ui";

/**
 * Preview: opens a PDF drawn with today's settings, for a sample order or a
 * real order number. Nothing is saved and no number is used.
 */
export function PreviewInvoice() {
  const toast = useToast();
  const [order, setOrder] = useState("");
  const [busy, setBusy] = useState(false);

  async function open(event: React.FormEvent) {
    event.preventDefault();
    const typed = order.trim();
    const url = `/api/invoices/preview${typed ? `?order=${encodeURIComponent(typed)}` : ""}`;
    if (typed) {
      // Check the order exists first, so a typo shows a message, not a blank tab.
      setBusy(true);
      const response = await fetch(url, { method: "GET" }).catch(() => null);
      setBusy(false);
      if (!response?.ok) {
        const data = (await response?.json().catch(() => null)) as {
          error?: string;
        } | null;
        toast(data?.error ?? "Couldn't make the preview.", "error");
        return;
      }
    }
    window.open(url, "_blank", "noopener");
  }

  return (
    <form onSubmit={open} className="flex flex-wrap items-center gap-2">
      <AdminInput
        aria-label="Order number to preview (optional)"
        placeholder="Order number (optional)"
        value={order}
        maxLength={30}
        onChange={(e) => setOrder(e.target.value)}
        className="w-48"
      />
      <AdminButton type="submit" variant="secondary" disabled={busy}>
        {order.trim()
          ? "Preview this order's invoice"
          : "Preview a sample invoice"}
      </AdminButton>
    </form>
  );
}

/** Runs the daily catch-up now. */
export function CheckNowButton() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <AdminButton
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const response = await fetch("/api/invoices/sweep", {
          method: "POST",
        }).catch(() => null);
        const data = (await response?.json().catch(() => null)) as {
          ok: boolean;
          invoices?: number;
          creditNotes?: number;
          emailed?: number;
        } | null;
        setBusy(false);
        if (!data?.ok) return toast("That didn't work. Try again.", "error");
        const made = (data.invoices ?? 0) + (data.creditNotes ?? 0);
        toast(
          made === 0
            ? "All caught up, nothing new to issue."
            : `Issued ${data.invoices ?? 0} invoice${data.invoices === 1 ? "" : "s"} and ${data.creditNotes ?? 0} credit note${data.creditNotes === 1 ? "" : "s"}, emailed ${data.emailed ?? 0}.`,
          "success",
        );
        router.refresh();
      }}
    >
      {busy ? "Checking..." : "Check now"}
    </AdminButton>
  );
}
