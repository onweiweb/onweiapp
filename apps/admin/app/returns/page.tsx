import Link from "next/link";
import {
  filterDate,
  filterOneOf,
  filterText,
  formatCurrency,
  istDayRange,
  getReturnPickups,
  readIthinkConfig,
} from "@onwei/core";
import { prisma, type Prisma, type ReturnStatus } from "@onwei/database";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import { RETURN_STATUS_LABELS } from "../_lib/orderStatusLabels";
import { ReturnSteps } from "../_components/OrderActions";
import {
  AdminBadge,
  AdminFilterBar,
  AdminPager,
  FilterCount,
  FilterDates,
  FilterSearch,
  FilterSelect,
  AdminTabLinks,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  EmptyState,
  returnStatusTone,
  PageHeader,
} from "../_components/ui";

const OPEN: ReturnStatus[] = ["REQUESTED", "APPROVED", "PICKED_UP", "RECEIVED"];
const TABS = [
  { id: "open", label: "Needs action" },
  { id: "done", label: "Finished" },
] as const;

export default async function ReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    page?: string;
    status?: string;
    kind?: string;
    q?: string;
    from?: string;
    to?: string;
  }>;
}) {
  await requirePageSession("return:view");
  const params = await searchParams;
  const tab = params.tab === "done" ? "done" : "open";
  const page = parsePage(params.page);
  const tabStatuses = (
    Object.keys(RETURN_STATUS_LABELS) as ReturnStatus[]
  ).filter((s) => (tab === "open" ? OPEN.includes(s) : !OPEN.includes(s)));
  const status = filterOneOf(params.status, tabStatuses);
  const kind = filterOneOf(params.kind, ["REFUND", "EXCHANGE"]);
  const query = filterText(params.q);
  const from = filterDate(params.from);
  const to = filterDate(params.to);
  const requested = istDayRange(from, to);
  const active = Boolean(status || kind || query || requested);

  const where: Prisma.ReturnRequestWhereInput = {
    status: status ?? (tab === "open" ? { in: OPEN } : { notIn: OPEN }),
    ...(kind ? { resolution: kind } : {}),
    ...(requested ? { requestedAt: requested } : {}),
    ...(query
      ? {
          OR: [
            {
              order: { orderNumber: { contains: query, mode: "insensitive" } },
            },
            {
              order: {
                customer: { name: { contains: query, mode: "insensitive" } },
              },
            },
            {
              order: {
                customer: { email: { contains: query, mode: "insensitive" } },
              },
            },
            {
              orderItem: {
                productName: { contains: query, mode: "insensitive" },
              },
            },
          ],
        }
      : {}),
  };
  const [fetched, total] = await Promise.all([
    prisma.returnRequest.findMany({
      where,
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            paymentMethod: true,
            customer: { select: { name: true, email: true } },
          },
        },
        orderItem: { select: { productName: true, sku: true } },
      },
      orderBy: [
        { requestedAt: tab === "open" ? "asc" : "desc" },
        { id: "asc" },
      ],
      ...pageWindow(page),
    }),
    active ? prisma.returnRequest.count({ where }) : Promise.resolve(0),
  ]);
  const { rows, hasNext } = trimPage(fetched);
  const pickups = await getReturnPickups(rows.map((r) => r.id));
  const ithinkConnected = readIthinkConfig() !== null;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Returns"
        description="Customers ask for returns from their order page. Approve or reject, book the courier pickup (or mark it picked up if the customer sends it), mark it received, then refund or send the exchange. Stock goes back only when you mark it received in good condition."
      />
      <AdminTabLinks basePath="/returns" tabs={TABS} active={tab} />

      <AdminFilterBar pathname="/returns" keep={{ tab }} active={active}>
        <FilterSearch
          label="Order number, customer or product"
          defaultValue={query}
        />
        <FilterSelect
          label="Status"
          name="status"
          allLabel="Any status"
          defaultValue={status}
          options={tabStatuses.map((s) => ({
            value: s,
            label: RETURN_STATUS_LABELS[s],
          }))}
        />
        <FilterSelect
          label="They want"
          name="kind"
          allLabel="Refund or exchange"
          defaultValue={kind}
          options={[
            { value: "REFUND", label: "Refund" },
            { value: "EXCHANGE", label: "Exchange" },
          ]}
        />
        <FilterDates label="Asked" from={from} to={to} />
      </AdminFilterBar>
      {active ? <FilterCount total={total} noun="returns" /> : null}

      {rows.length === 0 ? (
        <EmptyState
          title={
            active
              ? "Nothing matches these filters"
              : tab === "open"
                ? "Nothing waiting on you"
                : "No finished returns yet"
          }
          description={
            tab === "open" ? "New return requests show up here." : undefined
          }
        />
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Order</AdminTableHeaderCell>
            <AdminTableHeaderCell>Item</AdminTableHeaderCell>
            <AdminTableHeaderCell>Reason</AdminTableHeaderCell>
            <AdminTableHeaderCell>Wants</AdminTableHeaderCell>
            <AdminTableHeaderCell>Status</AdminTableHeaderCell>
            <AdminTableHeaderCell>Next step</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {rows.map((r) => {
              const refund = r.refundAmount
                ? formatCurrency(Math.round(Number(r.refundAmount) * 100))
                : "";
              return (
                <AdminTableRow key={r.id}>
                  <AdminTableCell>
                    <Link
                      href={`/orders/${r.order.id}`}
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      {r.order.orderNumber}
                    </Link>
                    <span className="block text-xs text-onwei-blue/60">
                      {r.order.customer.name ?? r.order.customer.email ?? ""}
                    </span>
                  </AdminTableCell>
                  <AdminTableCell>
                    {r.orderItem.productName || r.orderItem.sku} × {r.quantity}
                  </AdminTableCell>
                  <AdminTableCell>
                    {r.reason}
                    {r.customerNote ? (
                      <span className="block text-xs text-onwei-blue/60">
                        {r.customerNote}
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>
                    {r.resolution === "EXCHANGE"
                      ? "Exchange"
                      : `Refund ${refund}`}
                    {r.payoutUpi ? (
                      <span className="block text-xs text-onwei-blue/60">
                        UPI {r.payoutUpi}
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>
                    <AdminBadge tone={returnStatusTone(r.status)}>
                      {RETURN_STATUS_LABELS[r.status]}
                    </AdminBadge>
                  </AdminTableCell>
                  <AdminTableCell>
                    <ReturnSteps
                      returnId={r.id}
                      status={r.status}
                      resolution={r.resolution}
                      refundLabel={refund}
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
                  </AdminTableCell>
                </AdminTableRow>
              );
            })}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/returns"
        page={page}
        hasNext={hasNext}
        params={{ tab, status, kind, q: query, from, to }}
      />
    </main>
  );
}
