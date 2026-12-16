import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  customerHasInvoice,
  getCustomerOrder,
  getStoreSettings,
} from "@onwei/core";
import { getSession } from "../../../../lib/session";
import { SignInScreen } from "../../../login/SignInScreen";
import {
  ORDER_STATUS_LABELS,
  RETURN_BLOCKED_LABELS,
  RETURN_STATUS_LABELS,
  rupees,
} from "../../../../lib/messages/commerce";
import {
  CheckoutShell,
  HelpCard,
} from "../../../checkout/_components/CheckoutShell";
import { Card } from "../../../checkout/_components/parts";
import {
  OrderDetailsCard,
  OrderProgress,
  OrderSummaryCard,
} from "../../../checkout/_components/ResultParts";
import { RetryPayment } from "../../../checkout/_components/RetryPayment";
import { partPaymentChoices } from "../../../checkout/_components/partRetry";
import { PreorderPanel } from "./PreorderPanel";
import { ReturnForm } from "./ReturnForm";
import { CancelOrder } from "./CancelOrder";

export const metadata: Metadata = {
  title: "Your order",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const DATE = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export default async function OrderPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  const session = await getSession();
  if (!session)
    return (
      <SignInScreen
        next={`/account/orders/${encodeURIComponent(orderNumber)}`}
      />
    );
  const [order, settings, hasInvoice] = await Promise.all([
    getCustomerOrder(session.customerId, orderNumber),
    getStoreSettings(),
    customerHasInvoice(session.customerId, orderNumber).catch(() => false),
  ]);
  if (!order) notFound();

  // Unpaid online order: within the hold it can still be paid; after it,
  // it's about to be cancelled and was never paid.
  // (A part payment order is PENDING until its advance is paid.)
  const unpaid = order.status === "PENDING";
  const partCod = order.paymentMethod === "COD" && order.codAdvance > 0;
  const heading = order.awaitingPayment
    ? "Waiting for payment"
    : unpaid
      ? "Payment not finished"
      : order.status === "DELIVERED"
        ? "Delivered"
        : order.status === "CANCELLED"
          ? "Cancelled"
          : ORDER_STATUS_LABELS[order.status];

  return (
    <CheckoutShell header="site">
      <div className="grid grid-cols-1 gap-8 desk:grid-cols-[1fr_27.5rem] desk:gap-14">
        <div className="flex flex-col gap-6">
          <Link
            href="/account"
            className="w-fit font-grotesk text-[length:max(0.75rem,11px)] underline underline-offset-2"
          >
            ← All orders
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-onwei-blue px-3 py-1 font-grotesk text-[length:max(0.6875rem,10px)] uppercase tracking-[0.06em] text-onwei-beige">
              Order #{order.orderNumber}
            </span>
            <span className="font-grotesk text-[length:max(0.75rem,11px)]">
              Placed {DATE.format(order.placedAt)}
            </span>
          </div>
          <h1 className="font-display text-[length:max(3rem,34px)] font-bold uppercase leading-[0.95]">
            {heading}
          </h1>

          {order.awaitingPayment ? (
            <RetryPayment
              orderNumber={order.orderNumber}
              primaryLabel={
                partPaymentChoices(order)?.advanceLabel ?? "Complete payment"
              }
              alsoLink={partPaymentChoices(order)?.inFull}
              secondary={
                order.preorder
                  ? { label: "Back to shop", href: "/collection/all" }
                  : { label: "Back to bag", href: "/checkout" }
              }
              prefill={{
                name: order.address?.fullName,
                email: order.contactEmail,
                contact: order.address?.phone ?? order.contactPhone,
              }}
            />
          ) : order.status !== "CANCELLED" ? (
            <OrderProgress status={order.status} />
          ) : null}

          {order.preorder && order.status !== "PENDING" ? (
            <PreorderPanel
              info={order.preorder}
              cancelled={
                order.status === "CANCELLED" || order.status === "REFUNDED"
              }
              cashOnDelivery={order.payOnDelivery > 0}
            />
          ) : null}

          {order.trackingNumber ? (
            <p className="rounded-[1rem] bg-onwei-white px-5 py-3 font-grotesk text-[length:max(0.875rem,12px)]">
              Shipped with {order.courierName}. Tracking number{" "}
              {order.trackingUrl ? (
                <a
                  href={order.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold underline underline-offset-2"
                >
                  {order.trackingNumber}
                </a>
              ) : (
                <span className="font-bold">{order.trackingNumber}</span>
              )}
              .
            </p>
          ) : null}

          <OrderDetailsCard order={order} />
          {hasInvoice ? (
            <a
              href={`/api/account/orders/invoice?order=${encodeURIComponent(order.orderNumber)}`}
              data-no-loader
              className="w-fit font-grotesk text-[length:max(0.75rem,11px)] underline underline-offset-2"
            >
              Download invoice (PDF)
            </a>
          ) : null}

          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-[length:max(1.125rem,14px)] font-bold">
              Items
            </h2>
            <ul className="flex flex-col gap-2">
              {order.items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 font-grotesk text-[length:max(0.8125rem,11px)]"
                >
                  <span>
                    {item.productName}
                    {item.variantLabel ? ` (${item.variantLabel})` : ""} ×{" "}
                    {item.quantity}
                  </span>
                  <span className="text-onwei-blue/70">
                    {/* Just "Free": the gift's worth isn't shown here
                        (owner, 2026-12-10). */}
                    {item.isFree ? "Free" : null}
                    {!item.isFree &&
                    item.returnBlockedReason &&
                    order.status !== "PENDING" &&
                    order.status !== "RESERVED" &&
                    order.status !== "CANCELLED"
                      ? RETURN_BLOCKED_LABELS[item.returnBlockedReason]
                      : ""}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          {order.returns.length ? (
            <Card className="flex flex-col gap-3">
              <h2 className="font-display text-[length:max(1.125rem,14px)] font-bold">
                Your returns
              </h2>
              <ul className="flex flex-col gap-2">
                {order.returns.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-col gap-0.5 font-grotesk text-[length:max(0.8125rem,11px)]"
                  >
                    <span>
                      {r.productName} × {r.quantity}:{" "}
                      <span className="font-bold">
                        {RETURN_STATUS_LABELS[r.status]}
                      </span>
                      {r.resolution === "REFUND" && r.refundAmount
                        ? ` (refund ${rupees(r.refundAmount)})`
                        : r.resolution === "EXCHANGE"
                          ? " (exchange)"
                          : ""}
                    </span>
                    {r.rejectionReason ? (
                      <span className="text-onwei-blue/80">
                        {r.rejectionReason}
                      </span>
                    ) : null}
                    {r.pickupTrackingUrl && r.status === "APPROVED" ? (
                      <span className="text-onwei-blue/80">
                        A courier is coming to collect it.{" "}
                        <a
                          href={r.pickupTrackingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="underline"
                        >
                          Track the pickup
                        </a>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <ReturnForm
            orderNumber={order.orderNumber}
            items={order.items}
            reasons={settings.returnReasons}
            allowRefund={settings.returnsAllowRefund}
            allowExchange={settings.returnsAllowExchange}
            isCod={order.paymentMethod === "COD"}
            conditionNote={settings.returnConditionNote}
            shippingNote={settings.returnShippingNote}
            windowEnds={
              order.returnWindowEndsAt
                ? DATE.format(order.returnWindowEndsAt)
                : null
            }
          />

          {order.canCancel ? (
            <CancelOrder
              orderNumber={order.orderNumber}
              // What comes back: everything paid online (a part payment's
              // advance, or the full total).
              total={partCod ? order.codAdvance : order.total}
              paidOnline={Boolean(order.paidAt)}
            />
          ) : null}
          <HelpCard
            title="Questions about your order?"
            body="Get in touch and we'll get back to you within a day."
          />
        </div>
        <div className="desk:self-start">
          <OrderSummaryCard
            order={order}
            badge={
              partCod && !unpaid
                ? "Part paid"
                : order.paymentMethod === "COD" && !unpaid
                  ? "Cash on delivery"
                  : unpaid
                    ? "Not paid"
                    : "Paid"
            }
            totalLabel={
              partCod
                ? "Total"
                : order.paymentMethod === "COD"
                  ? "To pay on delivery"
                  : unpaid
                    ? "Total"
                    : "Total paid"
            }
          />
        </div>
      </div>
    </CheckoutShell>
  );
}
