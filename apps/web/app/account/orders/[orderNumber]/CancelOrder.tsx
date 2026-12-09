"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Card } from "../../../checkout/_components/parts";
import { rupees } from "../../../../lib/messages/commerce";

/**
 * "Cancel order" on My Account (owner, 2026-12-10): any time before it
 * ships, refunded automatically. No Figma frame; built in the checkout style.
 */
export function CancelOrder({
  orderNumber,
  total,
  paidOnline,
}: {
  orderNumber: string;
  total: number;
  paidOnline: boolean;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function cancel() {
    setWorking(true);
    setError(null);
    const response = await fetch("/api/account/orders/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderNumber, reason: reason.trim() || undefined }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      ok: boolean;
      refunded?: boolean;
      refundAmount?: number;
      message?: string;
    } | null;
    setWorking(false);
    if (!data?.ok) {
      setError(
        data?.message ??
          "That didn't go through. Check your connection and try again.",
      );
      return;
    }
    dialogRef.current?.close();
    setDone(
      data.refunded
        ? `Cancelled. ${rupees(data.refundAmount ?? total)} is on its way back to your card or UPI, usually in 5 to 7 working days.`
        : paidOnline
          ? "Cancelled. We'll send your refund shortly and email you when it's on its way."
          : "Cancelled. Nothing was charged, so there's nothing to refund.",
    );
    router.refresh();
  }

  if (done) {
    return (
      <Card>
        <p role="status" className="font-grotesk leading-[1.6]">
          {done}
        </p>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col items-start gap-3">
      <p className="font-grotesk text-[length:max(0.8125rem,11px)] leading-[1.6]">
        Changed your mind? You can cancel until it ships
        {paidOnline ? " and we'll refund you in full automatically." : "."}
      </p>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        className="rounded-full border border-onwei-blue px-5 py-2.5 font-grotesk text-[length:max(0.75rem,11px)] uppercase"
      >
        Cancel order
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={`${reasonId}-title`}
        className="m-auto w-[calc(100%-2rem)] max-w-[28rem] rounded-[1.5rem] bg-onwei-beige p-6 text-onwei-blue backdrop:bg-onwei-blue/40"
      >
        <div className="flex flex-col gap-4">
          <h2
            id={`${reasonId}-title`}
            className="font-display text-[length:max(1.5rem,20px)] font-bold uppercase leading-none"
          >
            Cancel order #{orderNumber}?
          </h2>
          <p className="font-grotesk text-[length:max(0.875rem,12px)] leading-[1.5]">
            {paidOnline
              ? `${rupees(total)} goes back to your card or UPI, usually in 5 to 7 working days. This can't be undone.`
              : "Your order will be cancelled. This can't be undone."}
          </p>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={reasonId}
              className="font-grotesk text-[length:max(0.75rem,11px)] uppercase"
            >
              Why are you cancelling? (optional)
            </label>
            <textarea
              id={reasonId}
              value={reason}
              maxLength={300}
              onChange={(event) => setReason(event.target.value)}
              className="min-h-20 rounded-[1rem] border border-onwei-blue bg-onwei-white p-3 font-grotesk text-[length:max(0.875rem,16px)]"
            />
          </div>
          {error ? (
            <p
              role="alert"
              className="font-grotesk text-[length:max(0.8125rem,11px)] text-[#b91c1c]"
            >
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={working}
              onClick={cancel}
              className="rounded-full bg-onwei-blue px-6 py-3 font-grotesk text-[length:max(0.8125rem,11px)] uppercase text-onwei-beige disabled:opacity-60"
            >
              {working ? "Cancelling..." : "Yes, cancel"}
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => dialogRef.current?.close()}
              className="rounded-full border border-onwei-blue px-6 py-3 font-grotesk text-[length:max(0.8125rem,11px)] uppercase"
            >
              Keep my order
            </button>
          </div>
        </div>
      </dialog>
    </Card>
  );
}
