import Link from "next/link";
import { hasPermission } from "@onwei/auth";
import {
  countOpenOrderShipments,
  deliveryLabel,
  filterOneOf,
  filterText,
  formatInr,
  formatIstDateTime,
  istDayRange,
  ORDER_VIEWS,
  orderViewWhere,
  paymentLabel,
  readIthinkConfig,
  REAL_ORDER_WHERE,
  unpaidAmount,
  type OrderViewId,
  ORDER_SOURCE_GROUPS,
  ORDER_SOURCE_LABELS,
  orderSourceLabel,
  orderSourceWhere,
} from "@onwei/core";
import { prisma } from "@onwei/database";
import type { Prisma } from "@onwei/database";
import { UpdateAllShipmentsButton } from "../_components/OrderDelivery";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import {
  AdminBadge,
  AdminFilterBar,
  AdminPager,
  AdminStat,
  AdminTabLinks,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  FilterCount,
  FilterDates,
  FilterSearch,
  FilterSelect,
  PageHeader,
} from "../_components/ui";

// Orders, laid out like Shopify, Amazon Seller Central and Shiprocket (owner,
// 2026-12-11): tabs that follow the work ("To ship" first), the money and the
// parcel as two separate labels, and checkouts nobody paid for on their own
// tab. Pre-orders wait on their ship date, not stock (owner, 2026-12-11).
// Labels and tabs come from core (commerce/orderBoard).

const VIEW_IDS = ORDER_VIEWS.map((view) => view.id);
const IST_OFFSET_MS = 330 * 60_000;
const SHIP_DAY = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

/** "2026-12-11" for today, or N days back, in India time. */
function istDay(daysBack = 0): string {
  return new Date(Date.now() + IST_OFFSET_MS - daysBack * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    page?: string;
    kind?: string;
    pay?: string;
    q?: string;
    from?: string;
    to?: string;
    flag?: string;
    source?: string;
  }>;
}) {
  const staff = await requirePageSession("order:view");
  const canUpdate = hasPermission(staff.permissions, "order:updateStatus");
  const params = await searchParams;
  const page = parsePage(params.page);
  const tab: OrderViewId = filterOneOf(params.tab, VIEW_IDS) ?? "to_ship";
  const kindFilter = filterOneOf(params.kind, ["PREORDER", "STANDARD"]);
  const payFilter = filterOneOf(params.pay, ["RAZORPAY", "COD", "PART_COD"]);
  const flagFilter = filterOneOf(params.flag, ["attention"]);
  // Where the purchase came from (owner, 2026-12-18).
  const sourceFilter = filterOneOf(params.source, ORDER_SOURCE_GROUPS);
  const query = filterText(params.q);
  const placed = istDayRange(params.from, params.to);
  const active = Boolean(
    kindFilter || payFilter || flagFilter || sourceFilter || query || placed,
  );

  const filters: Prisma.OrderWhereInput = {
    ...(kindFilter ? { kind: kindFilter } : {}),
    ...(sourceFilter ? { AND: [orderSourceWhere(sourceFilter)] } : {}),
    // "Cash on delivery" lists every cash order, part payments included.
    ...(payFilter === "PART_COD"
      ? { paymentMethod: "COD", codAdvance: { gt: 0 } }
      : payFilter
        ? { paymentMethod: payFilter }
        : {}),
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
  const now = new Date();
  const where: Prisma.OrderWhereInput = {
    AND: [orderViewWhere(tab, now), filters],
  };
  const today = istDayRange(istDay(), istDay());

  const [fetched, total, viewCounts, attention, codDue, todays, campaign] =
    await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          customer: { select: { name: true, email: true, phone: true } },
          preorderCampaign: { select: { expectedShipDate: true } },
          items: {
            select: { productName: true, quantity: true, isFree: true },
            orderBy: { id: "asc" },
          },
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
      // Tab counts follow the search and filters, like the list.
      Promise.all(
        ORDER_VIEWS.map((view) =>
          prisma.order.count({
            where: { AND: [orderViewWhere(view.id, now), filters] },
          }),
        ),
      ),
      prisma.order.count({
        where: { AND: [REAL_ORDER_WHERE, { needsAttention: { not: null } }] },
      }),
      prisma.order.aggregate({
        where: {
          AND: [
            REAL_ORDER_WHERE,
            {
              paymentMethod: "COD",
              codCollectedAt: null,
              status: {
                in: [
                  "CONFIRMED",
                  "PACKED",
                  "SHIPPED",
                  "OUT_FOR_DELIVERY",
                  "DELIVERED",
                ],
              },
            },
          ],
        },
        // Part payments: only what's left after the advance is cash.
        _sum: { total: true, codAdvance: true },
        _count: { _all: true },
      }),
      prisma.order.aggregate({
        where: {
          AND: [
            REAL_ORDER_WHERE,
            { status: { not: "CANCELLED" } },
            today ? { placedAt: today } : {},
          ],
        },
        _sum: { total: true },
        _count: { _all: true },
      }),
      prisma.preorderCampaign.findFirst({
        orderBy: { startsAt: "desc" },
        select: { expectedShipDate: true },
      }),
    ]);
  const counts = Object.fromEntries(
    ORDER_VIEWS.map((view, index) => [view.id, viewCounts[index] ?? 0]),
  ) as Record<OrderViewId, number>;
  const shipFrom = campaign?.expectedShipDate
    ? SHIP_DAY.format(campaign.expectedShipDate)
    : null;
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

  const keep = { tab };
  const dateLink = (from: string, to: string) =>
    `/orders?${new URLSearchParams({ tab, from, to }).toString()}`;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Orders"
        description="Paid and cash on delivery orders. Checkouts nobody paid for are on the Unpaid checkouts tab."
        actions={
          <>
            {openShipments > 0 ? (
              <UpdateAllShipmentsButton open={openShipments} />
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <AdminStat
          label="To ship"
          value={counts.to_ship}
          note="Paid or cash on delivery, not sent yet"
          href="/orders?tab=to_ship"
          tone={counts.to_ship > 0 ? "alert" : "plain"}
        />
        <AdminStat
          label="Pre-orders"
          value={counts.preorders}
          note={
            shipFrom ? `Paid, ship from ${shipFrom}` : "Paid, ship date not set"
          }
          href="/orders?tab=preorders"
        />
        <AdminStat
          label="Needs a look"
          value={attention}
          note="Payment or delivery problems"
          href="/orders?tab=all&flag=attention"
          tone={attention > 0 ? "alert" : "plain"}
        />
        <AdminStat
          label="Cash to collect"
          value={formatInr(
            Number(codDue._sum.total ?? 0) -
              Number(codDue._sum.codAdvance ?? 0),
          )}
          note={`${codDue._count._all} cash on delivery order${codDue._count._all === 1 ? "" : "s"}`}
          href="/orders?tab=all&pay=COD"
        />
        <AdminStat
          label="Today"
          value={formatInr(todays._sum.total ?? 0)}
          note={`${todays._count._all} order${todays._count._all === 1 ? "" : "s"} placed today`}
          href={dateLink(istDay(), istDay())}
        />
      </div>

      <AdminTabLinks
        basePath="/orders"
        active={tab}
        tabs={ORDER_VIEWS.map((view) => ({
          id: view.id,
          label: `${view.label} (${counts[view.id]})`,
        }))}
      />

      <AdminFilterBar pathname="/orders" keep={keep} active={active}>
        <FilterSearch
          label="Order number, name, email or phone"
          defaultValue={query}
        />
        <FilterSelect
          label="Payment"
          name="pay"
          allLabel="Online and cash"
          defaultValue={payFilter}
          options={[
            { value: "RAZORPAY", label: "Paid online" },
            { value: "COD", label: "Cash on delivery (full or part)" },
            { value: "PART_COD", label: "Part payment only" },
          ]}
        />
        <FilterSelect
          label="Type"
          name="kind"
          allLabel="Pre-orders and normal"
          defaultValue={kindFilter}
          options={[
            { value: "PREORDER", label: "Pre-orders" },
            { value: "STANDARD", label: "Normal orders" },
          ]}
        />
        <FilterSelect
          label="Source"
          name="source"
          allLabel="Every source"
          defaultValue={sourceFilter}
          options={ORDER_SOURCE_GROUPS.map((group) => ({
            value: group,
            label: ORDER_SOURCE_LABELS[group],
          }))}
        />
        <FilterSelect
          label="Needs a look"
          name="flag"
          allLabel="All orders"
          defaultValue={flagFilter}
          options={[
            { value: "attention", label: "Only ones that need a look" },
          ]}
        />
        <FilterDates label="Placed" from={params.from} to={params.to} />
      </AdminFilterBar>
      <p className="-mt-3 flex flex-wrap gap-3 text-sm text-onwei-blue/80">
        Placed:
        <Link className="underline" href={dateLink(istDay(), istDay())}>
          Today
        </Link>
        <Link className="underline" href={dateLink(istDay(6), istDay())}>
          Last 7 days
        </Link>
        <Link className="underline" href={dateLink(istDay(29), istDay())}>
          Last 30 days
        </Link>
      </p>
      {active ? <FilterCount total={total} noun="orders" /> : null}

      {orders.length === 0 ? (
        <p className="text-onwei-blue/70">
          {active
            ? "No orders match these filters."
            : tab === "to_ship"
              ? "Nothing to ship right now."
              : "No orders here yet."}
        </p>
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Order</AdminTableHeaderCell>
            <AdminTableHeaderCell>Placed</AdminTableHeaderCell>
            <AdminTableHeaderCell>Customer</AdminTableHeaderCell>
            <AdminTableHeaderCell>Items</AdminTableHeaderCell>
            <AdminTableHeaderCell>Source</AdminTableHeaderCell>
            <AdminTableHeaderCell>Payment</AdminTableHeaderCell>
            <AdminTableHeaderCell>Delivery</AdminTableHeaderCell>
            <AdminTableHeaderCell>Total</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {orders.map((order) => {
              const payment = paymentLabel(order);
              const delivery = deliveryLabel({
                ...order,
                shipsFrom: order.preorderCampaign?.expectedShipDate ?? null,
              });
              const bought = order.items.filter((item) => !item.isFree);
              const free = order.items.filter((item) => item.isFree);
              const itemCount = bought.reduce((n, i) => n + i.quantity, 0);
              const itemList = order.items
                .map(
                  (item) =>
                    `${item.productName} x ${item.quantity}${item.isFree ? " (free)" : ""}`,
                )
                .join("\n");
              const owed = unpaidAmount(order);
              return (
                <AdminTableRow key={order.id}>
                  <AdminTableCell>
                    <span className="flex items-center gap-2">
                      <Link
                        href={`/orders/${order.id}`}
                        className="font-medium underline-offset-2 hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                      {order.needsAttention ? (
                        <span
                          title={order.needsAttention}
                          aria-label={`Needs a look: ${order.needsAttention}`}
                          className="size-2.5 shrink-0 rounded-full bg-red-600"
                        />
                      ) : null}
                    </span>
                    {order.kind === "PREORDER" ? (
                      <span className="block text-xs text-onwei-blue/60">
                        Pre-order
                        {order.preorderTierLabel
                          ? ` · ${order.preorderTierLabel}`
                          : ""}
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell className="whitespace-nowrap text-sm">
                    {formatIstDateTime(order.placedAt)}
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
                  <AdminTableCell className="text-sm">
                    <span title={itemList} className="flex flex-col">
                      <span className="max-w-[14rem] truncate">
                        {bought[0]?.productName ?? "-"}
                        {bought.length > 1 ? ` +${bought.length - 1} more` : ""}
                      </span>
                      <span className="text-xs text-onwei-blue/60">
                        {itemCount} item{itemCount === 1 ? "" : "s"}
                        {free.length
                          ? ` · ${free.length} free gift${free.length === 1 ? "" : "s"}`
                          : ""}
                      </span>
                    </span>
                  </AdminTableCell>
                  <AdminTableCell className="text-sm">
                    <span className="block max-w-[10rem] truncate">
                      {orderSourceLabel(order)}
                    </span>
                    {order.utmCampaign ? (
                      <span
                        title={order.utmCampaign}
                        className="block max-w-[10rem] truncate text-xs text-onwei-blue/60"
                      >
                        {order.utmCampaign}
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>
                    <AdminBadge tone={payment.tone}>{payment.text}</AdminBadge>
                    {owed > 0 ? (
                      <span className="mt-1 block text-xs text-red-700">
                        {formatInr(owed / 100)} not paid, refunded
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>
                    <AdminBadge tone={delivery.tone}>
                      {delivery.text}
                    </AdminBadge>
                    {order.status === "CANCELLED" && order.cancelReason ? (
                      <span className="mt-1 block max-w-[14rem] text-xs text-onwei-blue/70">
                        {order.cancelReason}
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell className="whitespace-nowrap font-medium">
                    {formatInr(order.total)}
                  </AdminTableCell>
                </AdminTableRow>
              );
            })}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/orders"
        page={page}
        hasNext={hasNext}
        params={{
          tab,
          kind: kindFilter,
          pay: payFilter,
          flag: flagFilter,
          source: sourceFilter,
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
