"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminBadge, AdminButton, useConfirm, useToast } from "./ui";

export interface OrderInvoiceRow {
  id: string;
  type: "INVOICE" | "CREDIT_NOTE";
  number: string;
  issuedOn: string;
  total: string;
  emailed: boolean;
  warnings: string[];
}

/** The Invoice card on an order: download, email again, or issue one now. */
export function OrderInvoices({
  orderId,
  invoices,
  canIssue,
  issueBlocker,
}: {
  orderId: string;
  invoices: OrderInvoiceRow[];
  /** Staff can issue and the order is in a state that can be invoiced. */
  canIssue: boolean;
  /** Plain reason invoices can't be issued yet (no GSTIN), or null. */
  issueBlocker: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const hasInvoice = invoices.some((i) => i.type === "INVOICE");

  async function post(url: string, key: string) {
    setBusy(key);
    const response = await fetch(url, { method: "POST" }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok: boolean;
      error?: string;
      number?: string;
      emailed?: boolean;
    } | null;
    setBusy(null);
    return data ?? { ok: false };
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      {invoices.length === 0 ? (
        <p className="text-onwei-blue/70">No invoice yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {invoices.map((inv) => (
            <li key={inv.id} className="flex flex-wrap items-center gap-3">
              <span className="font-mono">{inv.number}</span>
              <span className="text-onwei-blue/70">
                {inv.type === "CREDIT_NOTE" ? "Credit note" : "Invoice"} ·{" "}
                {inv.issuedOn} · {inv.total}
              </span>
              {inv.warnings.length > 0 ? (
                <span title={inv.warnings.join("\n")}>
                  <AdminBadge tone="pending">Made with a fallback</AdminBadge>
                </span>
              ) : null}
              <a
                className="underline"
                href={`/api/invoices/${inv.id}/pdf`}
                target="_blank"
                rel="noreferrer"
              >
                Open PDF
              </a>
              {canIssue ? (
                <AdminButton
                  type="button"
                  variant="secondary"
                  disabled={busy !== null}
                  onClick={async () => {
                    const result = await post(
                      `/api/invoices/${inv.id}/email`,
                      inv.id,
                    );
                    if (!result.ok)
                      return toast(
                        result.error ?? "That didn't send.",
                        "error",
                      );
                    toast("Sent to the customer.", "success");
                    router.refresh();
                  }}
                >
                  {busy === inv.id
                    ? "Sending..."
                    : inv.emailed
                      ? "Email again"
                      : "Email it"}
                </AdminButton>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {invoices.some((i) => i.warnings.length > 0) ? (
        <ul className="list-disc pl-5 text-xs text-onwei-blue/70">
          {[...new Set(invoices.flatMap((i) => i.warnings))].map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
      {!hasInvoice && canIssue ? (
        issueBlocker ? (
          <p className="text-onwei-blue/70">{issueBlocker}</p>
        ) : (
          <AdminButton
            type="button"
            className="w-fit"
            disabled={busy !== null}
            onClick={async () => {
              const ok = await confirm({
                title: "Issue the invoice now?",
                message:
                  "It takes the next invoice number and can't be deleted. If the order is refunded later, a credit note is made for it.",
                confirmLabel: "Issue invoice",
              });
              if (!ok) return;
              const result = await post(
                `/api/orders/${orderId}/invoice`,
                "issue",
              );
              if (!result.ok)
                return toast(result.error ?? "That didn't work.", "error");
              toast(
                `Invoice ${result.number} issued${result.emailed ? " and emailed" : ""}.`,
                "success",
              );
              router.refresh();
            }}
          >
            {busy === "issue" ? "Issuing..." : "Issue invoice"}
          </AdminButton>
        )
      ) : null}
    </div>
  );
}
