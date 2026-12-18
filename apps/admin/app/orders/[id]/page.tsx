import { notFound } from "next/navigation";
import { hasPermission } from "@onwei/auth";
import {
  formatCurrency,
  getOrderParcelGaps,
  getOrderShipment,
  getReturnPickups,
  istDateOf,
  nextStatuses,
  readIthinkConfig,
  refundableAmount,
  amountOwed,
  type AddressSnapshot,
  cleanVariantLabel,
  getInvoiceSettings,
  invoiceBlocker,
  listOrderInvoices,
  INVOICEABLE_STATUSES,
  orderSourceLabel,
} from "@onwei/core";
import { prisma } from "@onwei/database";
import { requirePageSession } from "../../_lib/requirePageSession";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  RETURN_STATUS_LABELS,
} from "../../_lib/orderStatusLabels";
import { OrderStatusForm } from "../../_components/OrderStatusForm";
import { OrderDelivery } from "../../_components/OrderDelivery";
import { OrderInvoices } from "../../_components/OrderInvoices";
import {
  CancelOrderForm,
  RefundForm,
  RepayButton,
  CheckoutReminderButton,
  ReturnSteps,
  ShipForm,
  SimpleOrderAction,
} from "../../_components/OrderActions";
import {
  AdminBadge,
  AdminCard,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  orderStatusTone,
  paymentStatusTone,
  returnStatusTone,
  PageHeader,
} from "../../_components/ui";

const money = (value: { toString(): string } | number) =>
  formatCurrency(Math.round(Number(value.toString()) * 100));

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 font-display text-sm font-semibold uppercase text-onwei-blue/70">
      {children}
    </h2>
  );
}

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const staff = await requirePageSession("order:view");
  const canUpdate = hasPermission(staff.permissions, "order:updateStatus");
  const canRefund = hasPermission(staff.permissions, "order:refund");
  const canInvoice = hasPermission(staff.permissions, "invoice:manage");
  const { id } = await params;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      customer: true,
      items: { include: { productVariant: true }, orderBy: { id: "asc" } },
      statusHistory: { orderBy: { createdAt: "asc" } },
      payments: { orderBy: { createdAt: "desc" } },
      discounts: true,
      refunds: { orderBy: { createdAt: "desc" } },
      returnRequests: {
        include: { orderItem: true },
        orderBy: { requestedAt: "desc" },
      },
    },
  });

  if (!order) notFound();

  const address =
    order.shippingAddressSnapshot as unknown as AddressSnapshot | null;
  const [left, owed, shipment, parcelGaps, pickups, invoices, invoiceSettings] =
    await Promise.all([
      refundableAmount(order.id),
      amountOwed(order.id),
      getOrderShipment(order.id),
      getOrderParcelGaps(order.id),
      getReturnPickups(order.returnRequests.map((r) => r.id)),
      listOrderInvoices(order.id),
      getInvoiceSettings(),
    ]);
  const ithinkConnected = readIthinkConfig() !== null;
  // A parcel iThink has (or may have): the hand-ship form steps aside.
  const shipmentActive =
    shipment !== null &&
    !["CANCELLED", "FAILED", "RETURNED", "LOST"].includes(shipment.status);
  const sendable = order.status === "CONFIRMED" || order.status === "PACKED";
  const isCod = order.paymentMethod === "COD";
  // Part payment (owner, 2026-12-16): an advance online, the rest in cash.
  const advance = Number(order.codAdvance);
  const isPartCod = isCod && advance > 0;
  const cashDue = Number(order.total) - advance;
  // Staff move orders forward here; shipping has its own form (it needs the
  // tracking number) and cancelling has its own (it refunds).
  const simpleNext = nextStatuses(order.status).filter(
    (s) =>
      s !== "SHIPPED" &&
      s !== "CANCELLED" &&
      s !== "REFUNDED" &&
      s !== "RETURN_REQUESTED" &&
      s !== "RETURNED",
  );

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        back={{ href: "/orders", label: "Orders" }}
        title={`Order ${order.orderNumber}`}
        description={`${order.customer.name ?? order.contactEmail ?? order.contactPhone ?? "Customer"} · ${order.placedAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · ${isPartCod ? "Part payment" : isCod ? "Cash on delivery" : "Paid online"}`}
        actions={
          <span className="flex flex-wrap items-center gap-2">
            <AdminBadge tone={orderStatusTone(order.status)}>
              {ORDER_STATUS_LABELS[order.status]}
            </AdminBadge>
            {owed > 0 &&
            order.paymentMethod === "RAZORPAY" &&
            !["PENDING", "CANCELLED", "REFUNDED"].includes(order.status) ? (
              <AdminBadge tone="problem">
                Not paid, {money(owed / 100)} refunded
              </AdminBadge>
            ) : null}
          </span>
        }
      />

      {canUpdate &&
      (order.paymentMethod === "RAZORPAY" || isPartCod) &&
      !order.paidAt &&
      (order.status === "CANCELLED" || order.status === "PENDING") ? (
        <AdminCard className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            This checkout wasn&apos;t paid. The items are still in the
            shopper&apos;s bag: remind them on WhatsApp with a link to finish
            the order.
          </p>
          <CheckoutReminderButton orderId={order.id} />
        </AdminCard>
      ) : null}

      {order.needsAttention ? (
        <AdminCard className="flex flex-wrap items-center justify-between gap-3 border-2 border-onwei-black">
          <p className="text-sm font-semibold text-onwei-black">
            {order.needsAttention}
          </p>
          {canUpdate ? (
            <SimpleOrderAction
              orderId={order.id}
              path="attention"
              label="Mark as handled"
              done="Cleared."
            />
          ) : null}
        </AdminCard>
      ) : null}

      {shipment || sendable ? (
        <AdminCard className="flex flex-col gap-4">
          <Heading>Delivery (iThink)</Heading>
          <OrderDelivery
            orderId={order.id}
            connected={ithinkConnected}
            canSend={sendable}
            canUpdate={canUpdate}
            estimatedItems={parcelGaps}
            shipment={
              shipment
                ? {
                    reference: shipment.reference,
                    status: shipment.status,
                    awb: shipment.awb,
                    courier: shipment.courier,
                    courierStatus: shipment.courierStatus,
                    trackingUrl: shipment.trackingUrl,
                    error: shipment.error,
                    unsure: shipment.unsure,
                    needsTrackingNumber: shipment.needsTrackingNumber,
                    checkedOn: shipment.lastCheckedAt
                      ? istDateOf(shipment.lastCheckedAt)
                      : null,
                    attempts: shipment.attempts,
                    failedOn: shipment.failedDelivery
                      ? istDateOf(shipment.failedDelivery.at)
                      : null,
                    failedReason: shipment.failedDelivery?.reason ?? null,
                  }
                : null
            }
          />
        </AdminCard>
      ) : null}

      {canUpdate && sendable && !shipmentActive ? (
        <AdminCard className="flex flex-col gap-4">
          <Heading>Ship it by hand</Heading>
          <p className="text-sm text-onwei-blue/70">
            Only for an order sent without iThink: add the courier and tracking
            number yourself.
          </p>
          <ShipForm orderId={order.id} />
        </AdminCard>
      ) : null}

      {order.kind === "PREORDER" ? (
        <AdminCard className="flex flex-col gap-3">
          <Heading>Pre-order</Heading>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-onwei-blue/60">Lap locked in</dt>
              <dd>
                {order.discounts.find((d) => d.kind === "PREORDER")?.label ??
                  order.preorderTierLabel ??
                  "-"}
              </dd>
            </div>
          </dl>
          <p className="text-sm text-onwei-blue/80">
            Paid in full. Pre-orders aren&apos;t sent to iThink by themselves:
            when the stock is ready, send it with the delivery tools on this
            page.
          </p>
        </AdminCard>
      ) : null}

      {canUpdate &&
      simpleNext.length > 0 &&
      order.status !== "PENDING" &&
      order.status !== "RESERVED" ? (
        <AdminCard>
          <Heading>Move to the next step</Heading>
          <OrderStatusForm
            orderId={order.id}
            nextStatuses={simpleNext}
            statusLabels={ORDER_STATUS_LABELS}
          />
        </AdminCard>
      ) : null}

      {order.status === "PENDING" ? (
        <AdminCard>
          <p className="text-sm text-onwei-blue/80">
            Waiting for the customer to pay. If they don&apos;t, the order
            cancels itself
            {order.reservationExpiresAt
              ? ` at ${order.reservationExpiresAt.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}`
              : ""}{" "}
            and the items go back on sale. Nothing to do here.
          </p>
        </AdminCard>
      ) : null}

      <AdminCard>
        <Heading>Invoice</Heading>
        <OrderInvoices
          orderId={order.id}
          canIssue={canInvoice && INVOICEABLE_STATUSES.includes(order.status)}
          issueBlocker={invoiceBlocker(invoiceSettings)}
          invoices={invoices.map((inv) => ({
            id: inv.id,
            type: inv.type,
            number: inv.number,
            issuedOn: istDateOf(inv.issuedAt),
            total: money(inv.total),
            emailed: inv.emailedAt !== null,
            warnings: inv.warnings,
          }))}
        />
      </AdminCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminCard>
          <Heading>Deliver to</Heading>
          {address ? (
            <p className="text-sm leading-6">
              {address.fullName}
              <br />
              {address.line1}
              {address.line2 ? `, ${address.line2}` : ""}
              <br />
              {address.city}, {address.state} {address.postalCode}
              <br />
              {address.phone}
            </p>
          ) : (
            <p className="text-sm text-onwei-blue/60">
              No address saved on this order.
            </p>
          )}
          <p className="mt-3 text-sm">
            Contact:{" "}
            {[order.contactEmail, order.contactPhone]
              .filter(Boolean)
              .join(" · ") || "-"}
          </p>
          {order.trackingNumber ? (
            <p className="mt-2 text-sm">
              Shipped with {order.courierName}, tracking {order.trackingNumber}
            </p>
          ) : null}
          {/* Where the purchase came from (owner, 2026-12-18): the visit
              the order was placed in. */}
          <h3 className="mt-4 text-sm font-semibold">Where they came from</h3>
          <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
            <dt className="text-onwei-blue/70">Source</dt>
            <dd>{orderSourceLabel(order)}</dd>
            {order.utmCampaign ? (
              <>
                <dt className="text-onwei-blue/70">Campaign</dt>
                <dd className="break-all">{order.utmCampaign}</dd>
              </>
            ) : null}
            {order.utmContent ? (
              <>
                <dt className="text-onwei-blue/70">Ad</dt>
                <dd className="break-all">{order.utmContent}</dd>
              </>
            ) : null}
            {order.referrerHost ? (
              <>
                <dt className="text-onwei-blue/70">Sent from</dt>
                <dd className="break-all">{order.referrerHost}</dd>
              </>
            ) : null}
            {order.landingPage ? (
              <>
                <dt className="text-onwei-blue/70">First page</dt>
                <dd className="break-all">{order.landingPage}</dd>
              </>
            ) : null}
          </dl>
        </AdminCard>

        <AdminCard>
          <Heading>Money</Heading>
          <dl className="flex flex-col gap-1 text-sm">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd>{money(order.subtotal)}</dd>
            </div>
            {order.discounts.map((d) => (
              <div key={d.id} className="flex justify-between">
                <dt>
                  {d.label}
                  {d.code ? ` (${d.code})` : ""}
                </dt>
                <dd>
                  {d.freeShipping ? "Free delivery" : `−${money(d.amount)}`}
                </dd>
              </div>
            ))}
            <div className="flex justify-between">
              <dt>Delivery</dt>
              <dd>
                {Number(order.shippingTotal) === 0
                  ? "Free"
                  : money(order.shippingTotal)}
              </dd>
            </div>
            {Number(order.codFee) > 0 ? (
              <div className="flex justify-between">
                <dt>
                  {isPartCod ? "Part payment fee" : "Cash on delivery fee"}
                </dt>
                <dd>{money(order.codFee)}</dd>
              </div>
            ) : null}
            {Number(order.taxTotal) > 0 ? (
              <div className="flex justify-between text-onwei-blue/70">
                <dt>GST included</dt>
                <dd>{money(order.taxTotal)}</dd>
              </div>
            ) : (
              <div className="flex justify-between text-onwei-blue/70">
                <dt>GST</dt>
                <dd>Included (set GST rates on products to see it)</dd>
              </div>
            )}
            <div className="mt-1 flex justify-between border-t border-onwei-blue/10 pt-2 font-semibold">
              <dt>Total</dt>
              <dd>{money(order.total)}</dd>
            </div>
            {isPartCod ? (
              <>
                <div className="flex justify-between">
                  <dt>
                    Advance online
                    {order.paidAt ? "" : " (not paid yet)"}
                  </dt>
                  <dd>{money(advance)}</dd>
                </div>
                <div className="flex justify-between font-semibold">
                  <dt>Cash at the door</dt>
                  <dd>{money(cashDue)}</dd>
                </div>
              </>
            ) : null}
          </dl>
          {isCod ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              {order.codRemittedAt ? (
                <span className="w-full text-onwei-blue/70">
                  iThink paid this order&apos;s cash to you on{" "}
                  {istDateOf(order.codRemittedAt)} (see COD money).
                </span>
              ) : null}
              {order.codCollectedAt ? (
                <AdminBadge tone="success">Cash collected</AdminBadge>
              ) : (
                <>
                  <AdminBadge tone="pending">Cash to collect</AdminBadge>
                  {canUpdate &&
                  ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(
                    order.status,
                  ) ? (
                    <SimpleOrderAction
                      orderId={order.id}
                      path="cod-collected"
                      label="Cash collected"
                      confirmTitle="Mark cash as collected?"
                      confirmMessage={`Confirm the courier handed over ${money(cashDue)}.`}
                      done="Marked as collected."
                    />
                  ) : null}
                </>
              )}
            </div>
          ) : null}
        </AdminCard>
      </div>

      <AdminCard>
        <Heading>Items</Heading>
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Product</AdminTableHeaderCell>
            <AdminTableHeaderCell>SKU</AdminTableHeaderCell>
            <AdminTableHeaderCell>Qty</AdminTableHeaderCell>
            <AdminTableHeaderCell>Price each</AdminTableHeaderCell>
            <AdminTableHeaderCell>Discount</AdminTableHeaderCell>
            <AdminTableHeaderCell>Paid</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {order.items.map((item) => (
              <AdminTableRow key={item.id}>
                <AdminTableCell>
                  {item.productName || item.productVariant.sku}
                  {cleanVariantLabel(item.variantLabel) ? (
                    <span className="block text-xs text-onwei-blue/60">
                      {cleanVariantLabel(item.variantLabel)}
                    </span>
                  ) : null}
                </AdminTableCell>
                <AdminTableCell className="font-mono">
                  {item.sku || item.productVariant.sku}
                </AdminTableCell>
                <AdminTableCell>{item.quantity}</AdminTableCell>
                <AdminTableCell>{money(item.unitPrice)}</AdminTableCell>
                <AdminTableCell>
                  {Number(item.discountAmount)
                    ? `−${money(item.discountAmount)}`
                    : "-"}
                </AdminTableCell>
                <AdminTableCell>{money(item.totalAmount)}</AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      </AdminCard>

      <AdminCard>
        <Heading>Returns</Heading>
        {order.returnRequests.length === 0 ? (
          <p className="text-sm text-onwei-blue/60">
            No returns have been asked for on this order.
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {order.returnRequests.map((r) => (
              <li
                key={r.id}
                className="flex flex-col gap-2 border-t border-onwei-beige pt-3 first:border-t-0 first:pt-0"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <AdminBadge tone={returnStatusTone(r.status)}>
                    {RETURN_STATUS_LABELS[r.status]}
                  </AdminBadge>
                  <span className="text-sm font-medium">
                    {r.orderItem.productName} × {r.quantity}: {r.reason}
                  </span>
                  <span className="text-sm text-onwei-blue/70">
                    {r.resolution === "EXCHANGE"
                      ? "wants an exchange"
                      : `refund ${r.refundAmount ? money(r.refundAmount) : ""}`}
                    {r.payoutUpi ? ` to UPI ${r.payoutUpi}` : ""}
                  </span>
                </div>
                {r.customerNote ? (
                  <p className="text-sm text-onwei-blue/80">
                    Customer says: {r.customerNote}
                  </p>
                ) : null}
                {r.rejectionReason ? (
                  <p className="text-sm text-onwei-blue/80">
                    Rejected: {r.rejectionReason}
                  </p>
                ) : null}
                <ReturnSteps
                  returnId={r.id}
                  status={r.status}
                  resolution={r.resolution}
                  refundLabel={r.refundAmount ? money(r.refundAmount) : ""}
                  pickup={
                    pickups.get(r.id)
                      ? {
                          status: pickups.get(r.id)!.status,
                          awb: pickups.get(r.id)!.awb,
                          courierStatus: pickups.get(r.id)!.courierStatus,
                          trackingUrl: pickups.get(r.id)!.trackingUrl,
                          error: pickups.get(r.id)!.error,
                        }
                      : null
                  }
                  canBookPickup={ithinkConnected}
                />
              </li>
            ))}
          </ul>
        )}
      </AdminCard>

      <AdminCard>
        <Heading>Payments and refunds</Heading>
        {order.payments.length === 0 && order.refunds.length === 0 ? (
          <p className="text-sm text-onwei-blue/60">No payments yet.</p>
        ) : (
          <AdminTable>
            <AdminTableHead>
              <AdminTableHeaderCell>What</AdminTableHeaderCell>
              <AdminTableHeaderCell>Reference</AdminTableHeaderCell>
              <AdminTableHeaderCell>Amount</AdminTableHeaderCell>
              <AdminTableHeaderCell>Status</AdminTableHeaderCell>
            </AdminTableHead>
            <tbody>
              {order.payments.map((payment) => (
                <AdminTableRow key={payment.id}>
                  <AdminTableCell>
                    Payment (
                    {payment.provider === "cod"
                      ? "cash"
                      : (payment.method ?? payment.provider)}
                    )
                    {payment.errorReason ? (
                      <span className="block text-xs text-onwei-blue/60">
                        {payment.errorReason}
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell className="font-mono">
                    {payment.providerPaymentId}
                  </AdminTableCell>
                  <AdminTableCell>
                    {money(payment.amount)}
                    {Number(payment.refundedAmount) > 0 ? (
                      <span className="block text-xs">
                        refunded {money(payment.refundedAmount)}
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>
                    <AdminBadge tone={paymentStatusTone(payment.status)}>
                      {PAYMENT_STATUS_LABELS[payment.status]}
                    </AdminBadge>
                  </AdminTableCell>
                </AdminTableRow>
              ))}
              {order.refunds.map((refund) => (
                <AdminTableRow key={refund.id}>
                  <AdminTableCell>
                    Refund (
                    {refund.method === "MANUAL" ? "by staff" : "Razorpay"})
                    {refund.note ? (
                      <span className="block text-xs text-onwei-blue/60">
                        {refund.note}
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell className="font-mono">
                    {refund.providerRefundId ?? "-"}
                  </AdminTableCell>
                  <AdminTableCell>−{money(refund.amount)}</AdminTableCell>
                  <AdminTableCell>
                    <AdminBadge
                      tone={
                        refund.status === "FAILED"
                          ? "problem"
                          : refund.status === "PENDING"
                            ? "pending"
                            : "success"
                      }
                    >
                      {refund.status === "PROCESSED"
                        ? "Done"
                        : refund.status === "PENDING"
                          ? "On its way"
                          : "Failed"}
                    </AdminBadge>
                  </AdminTableCell>
                </AdminTableRow>
              ))}
            </tbody>
          </AdminTable>
        )}
        {canRefund &&
        !isCod &&
        owed >= 100 &&
        !["CANCELLED", "REFUNDED", "PENDING"].includes(order.status) ? (
          <div className="mt-4 border-t border-onwei-blue/10 pt-4">
            <p className="mb-2 text-sm text-onwei-blue/70">
              This order is open but {money(owed / 100)} of it isn&apos;t paid
              (the payment was refunded). Send the customer a link to pay it.
            </p>
            <RepayButton orderId={order.id} owedRupees={owed / 100} />
          </div>
        ) : null}
        {canRefund && (!isCod || isPartCod) && left > 0 ? (
          <div className="mt-4 border-t border-onwei-blue/10 pt-4">
            <p className="mb-2 text-sm text-onwei-blue/70">
              {isPartCod
                ? "Refund the advance paid online (for example, the parcel was refused and is coming back)."
                : "Give money back without a return (for example, goodwill)."}
            </p>
            <RefundForm orderId={order.id} maxRupees={left / 100} />
          </div>
        ) : null}
      </AdminCard>

      {canRefund &&
      (order.status === "CONFIRMED" || order.status === "PACKED") ? (
        <AdminCard>
          <Heading>Cancel order</Heading>
          <CancelOrderForm
            orderId={order.id}
            paidOnline={Boolean(order.paidAt)}
          />
        </AdminCard>
      ) : null}

      <AdminCard>
        <Heading>History</Heading>
        <ul className="flex flex-col gap-2">
          {order.statusHistory.map((entry) => (
            <li key={entry.id} className="text-sm">
              <AdminBadge tone={orderStatusTone(entry.status)}>
                {ORDER_STATUS_LABELS[entry.status]}
              </AdminBadge>
              <span className="ml-2 text-onwei-blue/60">
                {entry.createdAt.toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                })}
                {entry.note ? `, ${entry.note}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </AdminCard>
    </main>
  );
}
