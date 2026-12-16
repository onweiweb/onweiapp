"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminButton, AdminInput, Field, useConfirm, useToast } from "./ui";

async function post(
  url: string,
  body?: unknown,
): Promise<{
  ok: boolean;
  error?: string;
  message?: string;
  refunded?: boolean;
  refundProblem?: string;
}> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return (await response.json()) as { ok: boolean; error?: string };
  } catch {
    return {
      ok: false,
      error: "Something went wrong. Check your connection and try again.",
    };
  }
}

export function ShipForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [courierName, setCourier] = useState("");
  const [trackingNumber, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        const result = await post(`/api/orders/${orderId}/ship`, {
          courierName,
          trackingNumber,
        });
        setBusy(false);
        if (!result.ok)
          return toast(result.error ?? "That didn't work.", "error");
        toast(
          "Marked as shipped. The customer sees the tracking number on their order.",
          "success",
        );
        router.refresh();
      }}
    >
      <Field label="Courier" className="w-48">
        <AdminInput
          value={courierName}
          onChange={(e) => setCourier(e.target.value)}
          placeholder="e.g. Delhivery"
        />
      </Field>
      <Field label="Tracking number" className="w-56">
        <AdminInput
          value={trackingNumber}
          onChange={(e) => setTracking(e.target.value)}
        />
      </Field>
      <AdminButton
        type="submit"
        disabled={busy || !courierName.trim() || !trackingNumber.trim()}
      >
        {busy ? "Saving..." : "Mark shipped"}
      </AdminButton>
    </form>
  );
}

export function SimpleOrderAction({
  orderId,
  path,
  label,
  confirmTitle,
  confirmMessage,
  done,
}: {
  orderId: string;
  path: "cod-collected" | "attention";
  label: string;
  confirmTitle?: string;
  confirmMessage?: string;
  done: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  return (
    <AdminButton
      type="button"
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        if (
          confirmMessage &&
          !(await confirm({
            title: confirmTitle,
            message: confirmMessage,
            confirmLabel: label,
          }))
        )
          return;
        setBusy(true);
        const result = await post(`/api/orders/${orderId}/${path}`);
        setBusy(false);
        if (!result.ok)
          return toast(result.error ?? "That didn't work.", "error");
        toast(done, "success");
        router.refresh();
      }}
    >
      {label}
    </AdminButton>
  );
}

export function CancelOrderForm({
  orderId,
  paidOnline,
}: {
  orderId: string;
  paidOnline: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const ok = await confirm({
          title: "Cancel this order?",
          message: paidOnline
            ? "Stock goes back on sale, coupon uses are given back, and everything paid online (the full payment, or a part payment advance) is refunded through Razorpay. This can't be undone."
            : "Stock goes back on sale and coupon uses are given back. This can't be undone.",
          confirmLabel: "Cancel order",
          danger: true,
        });
        if (!ok) return;
        setBusy(true);
        const result = await post(`/api/orders/${orderId}/cancel`, { reason });
        setBusy(false);
        if (!result.ok)
          return toast(result.error ?? "That didn't work.", "error");
        toast(
          result.refundProblem
            ? `Cancelled, but the refund didn't go through: ${result.refundProblem}`
            : result.refunded
              ? "Cancelled and refunded."
              : "Cancelled.",
          result.refundProblem ? "error" : "success",
        );
        router.refresh();
      }}
    >
      <Field label="Reason (the customer sees this)" className="w-80">
        <AdminInput
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Out of stock after a stock count"
        />
      </Field>
      <AdminButton
        type="submit"
        variant="danger"
        disabled={busy || reason.trim().length < 3}
      >
        {busy ? "Cancelling..." : "Cancel order"}
      </AdminButton>
    </form>
  );
}

export function RefundForm({
  orderId,
  maxRupees,
}: {
  orderId: string;
  maxRupees: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const value = Number(amount);
        const ok = await confirm({
          title: `Refund ₹${value.toLocaleString("en-IN")}?`,
          message:
            "The money goes back to the way the customer paid, usually within 5 to 7 working days. This can't be undone.",
          confirmLabel: "Refund",
          danger: true,
        });
        if (!ok) return;
        setBusy(true);
        const result = await post(`/api/orders/${orderId}/refund`, {
          amount: value,
          note,
        });
        setBusy(false);
        if (!result.ok)
          return toast(result.error ?? "That didn't work.", "error");
        toast("Refund sent.", "success");
        setAmount("");
        setNote("");
        router.refresh();
      }}
    >
      <Field
        label={`Amount (₹, up to ${maxRupees.toLocaleString("en-IN")})`}
        className="w-56"
      >
        <AdminInput
          type="number"
          min={1}
          max={maxRupees}
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </Field>
      <Field label="Note for the record" className="w-72">
        <AdminInput
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Goodwill for late delivery"
        />
      </Field>
      <AdminButton
        type="submit"
        variant="secondary"
        disabled={busy || !(Number(amount) > 0)}
      >
        {busy ? "Refunding..." : "Refund"}
      </AdminButton>
    </form>
  );
}

type ReturnAction =
  "approve" | "reject" | "pickedUp" | "received" | "refund" | "exchanged";

/** The next step(s) for one return, depending on where it is. */
/** The return's courier pickup on iThink, if one was booked. */
export interface ReturnPickupData {
  status: string;
  awb: string | null;
  courierStatus: string | null;
  trackingUrl: string | null;
  error: string | null;
}

export function ReturnSteps({
  returnId,
  status,
  resolution,
  refundLabel,
  pickup = null,
  canBookPickup = false,
}: {
  returnId: string;
  status: string;
  resolution: "REFUND" | "EXCHANGE";
  refundLabel: string;
  pickup?: ReturnPickupData | null;
  /** iThink is connected here. */
  canBookPickup?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  async function run(
    action: ReturnAction,
    extra: Record<string, unknown> = {},
    done = "Done.",
  ) {
    setBusy(true);
    const result = await post(`/api/returns/${returnId}/action`, {
      action,
      ...extra,
    });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? "That didn't work.", "error");
    toast(done, "success");
    setRejecting(false);
    router.refresh();
  }

  async function pickupAction(action: "book" | "cancel" | "refresh") {
    if (action === "cancel") {
      const ok = await confirm({
        title: "Cancel the pickup?",
        message: "The courier won't come for it. You can book it again later.",
        confirmLabel: "Cancel pickup",
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    const result = await post(`/api/returns/${returnId}/pickup`, { action });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? "That didn't work.", "error");
    toast(result.message ?? "Done.", "success");
    router.refresh();
  }

  const pickupOpen =
    pickup !== null && !["CANCELLED", "FAILED"].includes(pickup.status);
  const showBook = canBookPickup && status === "APPROVED" && !pickupOpen;

  if (rejecting) {
    return (
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Why (the customer sees this)" className="w-72">
          <AdminInput
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Item shows signs of use"
          />
        </Field>
        <AdminButton
          type="button"
          variant="danger"
          disabled={busy || reason.trim().length < 3}
          onClick={() => run("reject", { reason }, "Return rejected.")}
        >
          Reject
        </AdminButton>
        <AdminButton
          type="button"
          variant="secondary"
          onClick={() => setRejecting(false)}
        >
          Back
        </AdminButton>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {status === "REQUESTED" ? (
        <>
          <AdminButton
            type="button"
            disabled={busy}
            onClick={() => run("approve", {}, "Approved. Arrange the pickup.")}
          >
            Approve
          </AdminButton>
          <AdminButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => setRejecting(true)}
          >
            Reject
          </AdminButton>
        </>
      ) : null}
      {pickup && (status === "APPROVED" || status === "PICKED_UP") ? (
        <p className="w-full text-xs text-onwei-blue/70">
          {pickup.status === "SENDING"
            ? (pickup.error ?? "Pickup sent to iThink, waiting for its reply.")
            : pickup.status === "FAILED"
              ? `Pickup not booked: ${pickup.error ?? "iThink refused it."}`
              : pickup.status === "CANCELLED"
                ? "Pickup cancelled."
                : `Pickup ${pickup.awb ?? ""}: ${pickup.courierStatus ?? "booked, courier coming"}`}
          {pickup.trackingUrl && pickupOpen ? (
            <>
              {" "}
              <a
                href={pickup.trackingUrl}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                Track
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      {showBook ? (
        <AdminButton
          type="button"
          disabled={busy}
          onClick={() => pickupAction("book")}
        >
          {busy ? "Booking..." : "Book pickup"}
        </AdminButton>
      ) : null}
      {canBookPickup && pickupOpen && status === "APPROVED" ? (
        <>
          <AdminButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => pickupAction("refresh")}
          >
            Get latest update
          </AdminButton>
          {pickup?.status === "BOOKED" ? (
            <AdminButton
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => pickupAction("cancel")}
            >
              Cancel pickup
            </AdminButton>
          ) : null}
        </>
      ) : null}
      {status === "APPROVED" && !pickupOpen ? (
        <AdminButton
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => run("pickedUp", {}, "Marked as picked up.")}
        >
          Customer sent it, picked up
        </AdminButton>
      ) : null}
      {status === "APPROVED" || status === "PICKED_UP" ? (
        <>
          <AdminButton
            type="button"
            disabled={busy}
            onClick={() =>
              run("received", { restock: true }, "Received. Back in stock.")
            }
          >
            Received, put back in stock
          </AdminButton>
          <AdminButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() =>
              run("received", { restock: false }, "Received, not restocked.")
            }
          >
            Received, damaged
          </AdminButton>
        </>
      ) : null}
      {status === "RECEIVED" && resolution === "REFUND" ? (
        <AdminButton
          type="button"
          disabled={busy}
          onClick={async () => {
            const ok = await confirm({
              title: `Refund ${refundLabel}?`,
              message: "This sends the money back. It can't be undone.",
              confirmLabel: "Refund",
              danger: true,
            });
            if (ok) await run("refund", {}, "Refunded.");
          }}
        >
          Refund {refundLabel}
        </AdminButton>
      ) : null}
      {status === "RECEIVED" && resolution === "EXCHANGE" ? (
        <AdminButton
          type="button"
          disabled={busy}
          onClick={() =>
            run(
              "exchanged",
              { note: "Replacement sent" },
              "Marked as exchanged.",
            )
          }
        >
          Replacement sent
        </AdminButton>
      ) : null}
    </div>
  );
}

/**
 * "Ask to pay again" (owner, 2026-12-10): for an open online order whose
 * payment was refunded by mistake. Razorpay texts and emails the customer a
 * payment link for what's owed; the link is shown here to copy too.
 */
export function RepayButton({
  orderId,
  owedRupees,
}: {
  orderId: string;
  owedRupees: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <AdminButton
        type="button"
        disabled={busy}
        onClick={async () => {
          const ok = await confirm({
            title: `Ask the customer to pay ₹${owedRupees.toLocaleString("en-IN")} again?`,
            message:
              "Razorpay sends them a payment link by SMS and email. It stays open for 7 days. The order is marked paid when they pay.",
            confirmLabel: "Send payment link",
          });
          if (!ok) return;
          setBusy(true);
          const result = (await post(`/api/orders/${orderId}/repay`, {})) as {
            ok: boolean;
            error?: string;
            url?: string;
          };
          setBusy(false);
          if (!result.ok)
            return toast(result.error ?? "That didn't work.", "error");
          setUrl(result.url ?? null);
          toast("Payment link sent to the customer.", "success");
          router.refresh();
        }}
      >
        {busy ? "Sending..." : "Ask to pay again"}
      </AdminButton>
      {url ? (
        <p className="text-sm">
          Link to share on WhatsApp too:{" "}
          <a href={url} className="underline" target="_blank" rel="noreferrer">
            {url}
          </a>
        </p>
      ) : null}
    </div>
  );
}

/**
 * "Remind on WhatsApp" (owner, 2026-12-16): for an online checkout that
 * wasn't paid. Sends the Finish your order message with a link to checkout
 * (their bag still has the items). Once a day per order.
 */
export function CheckoutReminderButton({ orderId }: { orderId: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <AdminButton
      type="button"
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        const ok = await confirm({
          title: "Remind them on WhatsApp?",
          message:
            "Sends the Finish your order message with a link to checkout, where their items are still in the bag.",
          confirmLabel: "Send reminder",
        });
        if (!ok) return;
        setBusy(true);
        const result = await post(`/api/orders/${orderId}/checkout-reminder`);
        setBusy(false);
        if (!result.ok)
          return toast(result.error ?? "That didn't work.", "error");
        toast("Reminder sent on WhatsApp.", "success");
        router.refresh();
      }}
    >
      {busy ? "Sending..." : "Remind on WhatsApp"}
    </AdminButton>
  );
}
