import Link from "next/link";
import { hasPermission } from "@onwei/auth";
import {
  countOpenOrderShipments,
  filterOneOf,
  filterText,
  istDayRange,
  readIthinkConfig,
  formatIstDate,
  isUnpaidCheckout,
  unpaidAmount,
  UNPAID_CHECKOUT_WHERE,
} from "@onwei/core";
import { prisma } from "@onwei/database";
import { UpdateAllShipmentsButton } from "../_components/OrderDelivery";
import type { OrderStatus, Prisma } from "@onwei/database";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import { ORDER_STATUS_LABELS } from "../_lib/orderStatusLabels";
import {
  AdminBadge,
  AdminFilterBar,
  AdminPager,
  FilterCount,
  FilterDates,
  FilterSearch,
  FilterSelect,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  orderStatusTone,
  PageHeader,
} from "../_components/ui";

const STATUS_OPTIONS = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    page?: string;
    kind?: string;
    pay?: string;
    q?: string;
    from?: string;
    to?: string;
    flag?: string;
    unpaid?: string;
  }>;
}) {
  const staff = await requirePageSession("order:view");
  const canUpdate = hasPermission(staff.permissions, "order:updateStatus");
  const params = await searchParams;
  const page = parsePage(params.page);
  const kindFilter = filterOneOf(params.kind, ["PREORDER", "STANDARD"]);
  const statusFilter = filterOneOf(params.status, STATUS_OPTIONS);
  const payFilter = filterOneOf(params.pay, ["RAZORPAY", "COD"]);
  const flagFilter = filterOneOf(params.flag, ["attention"]);
  // Checkouts nobody paid for are hidden unless asked for (owner, 2026-12-11).
  const unpaidFilter = filterOneOf(params.unpaid, ["show", "only"]);
  const query = filterText(params.q);
  const placed = istDayRange(params.from, params.to);
  const active = Boolean(
    kindFilter ||
    statusFilter ||
    payFilter ||
    flagFilter ||
    unpaidFilter ||
    query ||
    placed,
  );

  const where: Prisma.OrderWhereInput = {
    deletedAt: null,
    AND: [
      unpaidFilter === "only"
        ? UNPAID_CHECKOUT_WHERE
        : unpaidFilter === "show"
          ? {}
          : { NOT: UNPAID_CHECKOUT_WHERE },
    ],
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(kindFilter ? { kind: kindFilter } : {}),
    ...(payFilter ? { paymentMethod: payFilter } : {}),
    ...(flagFilter ? { needsAttention: { not: null } } : {}),
    ...(placed ? { placedAt: placed } : {}),
    ...(query
      ? {
          OR: [
            { orderNumber: { contains: query, mode: "insensitive" } },
            { contactEmail: { contains: query, mode: "insensitive" } },
            { contactPhone: { contains: query.replace(/\s+/g, "") } },
            { customer: { name: { contains: query, mode: "insensitive" } } },
            { customer: { email: { contains: query, mode: "insensitive" } } },
            { customer: { phone: { contains: query.replace(/\s+/g, "") } } },
          ],
        }
      : {}),
  };
  const [fetched, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        customer: true,
        payments: {
          select: {
            provider: true,
            status: true,
            amount: true,
            refundedAmount: true,
          },
        },
      },
      orderBy: [{ placedAt: "desc" }, { id: "desc" }],
      ...pageWindow(page),
    }),
    active ? prisma.order.count({ where }) : Promise.resolve(0),
  ]);
  const { rows: orders, hasNext } = trimPage(fetched);
  // Shoppers who signed in with a phone have no email on the order; show
  // the one from their Insider or waitlist signup instead (owner, 2026-12-10).
  const phonesWithoutEmail = [
    ...new Set(
      orders
        .filter((o) => !o.contactEmail && !o.customer.email)
        .map((o) => o.contactPhone ?? o.customer.phone)
        .filter((phone): phone is string => Boolean(phone)),
    ),
  ];
  const signupEmails = new Map(
    phonesWithoutEmail.length
      ? (
          await prisma.waitlistEntry.findMany({
            where: { phone: { in: phonesWithoutEmail } },
            select: { phone: true, email: true },
          })
        ).map((entry) => [entry.phone, entry.email])
      : [],
  );
  const openShipments =
    canUpdate && readIthinkConfig() ? await countOpenOrderShipments() : 0;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Orders"
        description="Every order placed on the store."
        actions={
          <>
            {openShipments > 0 ? (
              <UpdateAllShipmentsButton open={openShipments} />
            ) : null}
          </>
        }
      />

      <AdminFilterBar pathname="/orders" active={active}>
        <FilterSearch
          label="Order number, name, email or phone"
          defaultValue={query}
        />
        <FilterSelect
          label="Status"
          name="status"
          allLabel="All statuses"
          defaultValue={statusFilter}
          options={STATUS_OPTIONS.map((option) => ({
            value: option,
            label: ORDER_STATUS_LABELS[option],
          }))}
        />
        <FilterSelect
          label="Type"
          name="kind"
          allLabel="All orders"
          defaultValue={kindFilter}
          options={[
            { value: "STANDARD", label: "Normal orders" },
            { value: "PREORDER", label: "Pre-orders" },
          ]}
        />
        <FilterSelect
          label="Payment"
          name="pay"
          allLabel="Any payment"
          defaultValue={payFilter}
          options={[
            { value: "RAZORPAY", label: "Paid online" },
            { value: "COD", label: "Cash on delivery" },
          ]}
        />
        <FilterSelect
          label="Needs a look"
          name="flag"
          allLabel="All orders"
          defaultValue={flagFilter}
          options={[{ value: "attention", label: "Needs attention" }]}
        />
        <FilterSelect
          label="Unpaid checkouts"
          name="unpaid"
          allLabel="Hide unpaid checkouts"
          defaultValue={unpaidFilter}
          options={[
            { value: "show", label: "Show unpaid checkouts" },
            { value: "only", label: "Only unpaid checkouts" },
          ]}
        />
        <FilterDates label="Placed" from={params.from} to={params.to} />
      </AdminFilterBar>
      {active ? <FilterCount total={total} noun="orders" /> : null}

      {orders.length === 0 ? (
        <p className="text-onwei-blue/70">
          {active
            ? "No orders match these filters."
            : "No orders yet, they'll show up here once a customer checks out."}
        </p>
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Order</AdminTableHeaderCell>
            <AdminTableHeaderCell>Customer</AdminTableHeaderCell>
            <AdminTableHeaderCell>Placed</AdminTableHeaderCell>
            <AdminTableHeaderCell>Status</AdminTableHeaderCell>
            <AdminTableHeaderCell>Total</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {orders.map((order) => (
              <AdminTableRow key={order.id}>
                <AdminTableCell>
                  <Link
                    href={`/orders/${order.id}`}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {order.orderNumber}
                  </Link>
                  {order.kind === "PREORDER" ? (
                    <span className="block text-xs text-onwei-blue/60">
                      Pre-order
                      {order.preorderTierLabel
                        ? `, ${order.preorderTierLabel}`
                        : ""}
                    </span>
                  ) : null}
                </AdminTableCell>
                <AdminTableCell>
                  <CustomerCell
                    name={order.customer.name}
                    email={
                      order.contactEmail ??
                      order.customer.email ??
                      signupEmails.get(
                        order.contactPhone ?? order.customer.phone ?? "",
                      ) ??
                      null
                    }
                    phone={order.contactPhone ?? order.customer.phone}
                  />
                </AdminTableCell>
                <AdminTableCell>{formatIstDate(order.placedAt)}</AdminTableCell>
                <AdminTableCell>
                  {isUnpaidCheckout(order) ? (
                    <AdminBadge tone="pending">Not paid</AdminBadge>
                  ) : (
                    <AdminBadge tone={orderStatusTone(order.status)}>
                      {ORDER_STATUS_LABELS[order.status]}
                    </AdminBadge>
                  )}
                  {order.status === "CANCELLED" && order.cancelReason ? (
                    <span className="mt-1 block max-w-[16rem] text-sm text-onwei-blue/70">
                      {order.cancelReason}
                    </span>
                  ) : null}
                  {order.needsAttention ? (
                    <span className="mt-1 block">
                      <AdminBadge tone="problem">Needs a look</AdminBadge>
                    </span>
                  ) : null}
                  {unpaidAmount(order) > 0 ? (
                    <span className="mt-1 block">
                      <AdminBadge tone="problem">
                        Not paid, ₹
                        {(unpaidAmount(order) / 100).toLocaleString("en-IN")}{" "}
                        refunded
                      </AdminBadge>
                    </span>
                  ) : null}
                </AdminTableCell>
                <AdminTableCell>
                  {order.currency} {order.total.toString()}
                </AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/orders"
        page={page}
        hasNext={hasNext}
        params={{
          status: statusFilter,
          kind: kindFilter,
          pay: payFilter,
          flag: flagFilter,
          unpaid: unpaidFilter,
          q: query,
          from: params.from,
          to: params.to,
        }}
      />
    </main>
  );
}

/** Name, email and phone stacked, whichever the order has. */
function CustomerCell({
  name,
  email,
  phone,
}: {
  name: string | null;
  email: string | null;
  phone: string | null;
}) {
  if (!name && !email && !phone) return <>-</>;
  return (
    <div className="flex flex-col">
      {name ? <span className="font-medium">{name}</span> : null}
      {email ? (
        <span className="break-all text-xs text-onwei-blue/80">{email}</span>
      ) : null}
      {phone ? (
        <span className="text-xs text-onwei-blue/80">{phone}</span>
      ) : null}
    </div>
  );
}
