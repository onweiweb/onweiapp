import type { Metadata } from "next";
import Link from "next/link";
import { formatIstDate, getAccountSummary, purchaseEventId } from "@onwei/core";
import { metaCartData } from "@onwei/core/meta-shop";
import { PurchaseBeacon } from "../_components/PurchaseBeacon";
import { isFreshPurchase } from "../_components/freshPurchase";
import { CheckoutShell, HelpCard } from "../_components/CheckoutShell";
import { loadResultOrder } from "../_components/loadOrder";
import {
  OrderDetailsCard,
  OrderProgress,
  OrderSummaryCard,
  ResultIcon,
  ResultTag,
} from "../_components/ResultParts";
import { AutoRefresh } from "../_components/RetryPayment";
import { rupees } from "../../../lib/messages/commerce";

export const metadata: Metadata = {
  title: "Order confirmed",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

// Figma "Checkout – Payment successful" (1257:7316 desktop, 1257:7898 mobile).

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order, customerId } = await loadResultOrder(searchParams);
  const account = await getAccountSummary(customerId);
  const firstName =
    account?.name?.split(/\s+/)[0] ??
    order.address?.fullName.split(/\s+/)[0] ??
    null;
  const confirming = order.status === "PENDING";
  // Paid, but the order had already closed (the hold ran out first). The
  // payment is kept and staff decide; never "You're all set" (audit
  // 2026-12-10).
  const paidLate = order.status === "CANCELLED";
  const preorder = order.preorder && !confirming ? order.preorder : null;
  // Part payment (owner, 2026-12-16): the advance is paid, the rest is cash.
  const partPaid = order.paymentMethod === "COD" && order.codAdvance > 0;
  const cashLine =
    order.payOnDelivery > 0
      ? ` Keep ${rupees(order.payOnDelivery)} ready for the courier, in cash or UPI.`
      : "";

  return (
    <CheckoutShell>
      <div className="grid grid-cols-1 gap-8 desk:grid-cols-[1fr_27.5rem] desk:gap-14">
        <div className="flex flex-col gap-6">
          <ResultIcon tone="ok" />
          <ResultTag
            label={`Order #${order.orderNumber} · ${paidLate ? "Checking" : confirming ? "Confirming" : "Confirmed"}`}
            note={paidLate ? "We've got your payment" : "Good move!"}
          />
          <h1 className="font-display text-[length:max(3rem,34px)] font-bold uppercase leading-[0.95]">
            {paidLate
              ? "We're checking your order"
              : confirming
                ? "Confirming your payment"
                : firstName
                  ? `Thanks, ${firstName}!`
                  : "Thank you!"}
            {confirming || paidLate ? null : (
              <>
                <br />
                {preorder ? "Your pre-order is in." : "You're all set."}
              </>
            )}
          </h1>
          {paidLate ? (
            <p className="font-grotesk text-[length:max(0.9375rem,13px)] leading-[1.6]">
              Your payment reached us just after this order&apos;s time ran out,
              so a person on our team is checking it. Your money is safe.
              We&apos;ll be in touch within a day: either your order goes ahead,
              or you get a full refund.
            </p>
          ) : confirming ? (
            <>
              <AutoRefresh />
              <p className="font-grotesk text-[length:max(0.9375rem,13px)] leading-[1.6]">
                This takes a few seconds. Keep this page open; it updates by
                itself. If money left your account and this doesn&apos;t update,
                don&apos;t worry: you&apos;ll either get your order or a full
                refund.
              </p>
            </>
          ) : preorder ? (
            <p className="font-grotesk text-[length:max(0.9375rem,13px)] leading-[1.6]">
              {order.payOnDelivery > 0 ? "It's confirmed" : "It's paid in full"}
              {preorder.tierLabel ? ` at the ${preorder.tierLabel} price` : ""}.
              {cashLine}{" "}
              {order.contactEmail
                ? `We've sent the details to ${order.contactEmail}. `
                : ""}
              We&apos;ll pack it with its gifts and send it as soon as it&apos;s
              ready
              {preorder.expectedShipDate
                ? `, expected around ${formatIstDate(new Date(preorder.expectedShipDate))}`
                : ""}
              .
            </p>
          ) : (
            <p className="font-grotesk text-[length:max(0.9375rem,13px)] leading-[1.6]">
              {order.contactEmail
                ? `We've sent your confirmation to ${order.contactEmail}. `
                : ""}
              We&apos;re packing your order now and you&apos;ll get tracking
              details as soon as it ships.{cashLine}
            </p>
          )}
          {confirming || paidLate || !isFreshPurchase(order) ? null : (
            <PurchaseBeacon
              orderNumber={order.orderNumber}
              eventId={purchaseEventId(order.orderNumber)}
              total={order.total}
              paymentMethod={
                order.paymentMethod !== "COD"
                  ? "RAZORPAY"
                  : partPaid
                    ? "PART_COD"
                    : "COD"
              }
              metaParams={{
                // Same details our server sends Meta for this purchase.
                ...metaCartData(
                  order.items
                    .filter((item) => !item.isFree)
                    .map((item) => ({
                      variantId: item.id,
                      productId: item.productId,
                      productName: item.productName,
                      quantity: item.quantity,
                      total: item.total,
                    })),
                  order.total,
                ),
                order_id: order.orderNumber,
                order_kind: order.preorder ? "preorder" : "standard",
                payment_method:
                  order.paymentMethod !== "COD"
                    ? "online"
                    : partPaid
                      ? "part_cod"
                      : "cod",
              }}
            />
          )}
          <OrderProgress status={order.status} />
          <OrderDetailsCard order={order} />
          <div className="flex flex-wrap gap-3">
            <Link
              href="/collection/all"
              className="ui-btn flex h-12 items-center rounded-full bg-onwei-blue px-7 font-grotesk text-[length:max(0.8125rem,11px)] uppercase tracking-[0.04em] text-onwei-beige"
            >
              Continue shopping
            </Link>
            <Link
              href={`/account/orders/${order.orderNumber}`}
              className="ui-btn flex h-12 items-center rounded-full border border-onwei-blue px-7 font-grotesk text-[length:max(0.8125rem,11px)] uppercase tracking-[0.04em]"
            >
              Track your order
            </Link>
          </div>
          <HelpCard
            title="Questions about your order?"
            body="Reply to your confirmation email or get in touch, and we'll get back to you within a day."
          />
        </div>
        <div className="desk:self-start">
          <OrderSummaryCard
            order={order}
            badge={
              partPaid
                ? confirming
                  ? "Confirming"
                  : "Part paid"
                : order.paymentMethod === "COD"
                  ? "Cash on delivery"
                  : confirming
                    ? "Confirming"
                    : "Paid"
            }
            totalLabel={
              partPaid
                ? "Total"
                : order.paymentMethod === "COD"
                  ? "To pay on delivery"
                  : "Total paid"
            }
          />
        </div>
      </div>
    </CheckoutShell>
  );
}
