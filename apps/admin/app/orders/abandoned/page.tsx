import Link from "next/link";
import {
  filterOneOf,
  filterText,
  formatInr,
  formatIstDateTime,
  istDayRange,
  UNPAID_CHECKOUT_WHERE,
} from "@onwei/core";
import { prisma } from "@onwei/database";
import type { Prisma } from "@onwei/database";
import { requirePageSession } from "../../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../../_lib/pagination";
import {
  AdminBadge,
  AdminFilterBar,
  AdminPager,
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
} from "../../_components/ui";

// Checkouts that never got paid, kept apart from real orders like Shopify's
// "Abandoned checkouts" (owner, 2026-12-11). "Still paying" is a checkout
// whose payment window is open; "Not paid" is one the system closed.

export default async function AbandonedCheckoutsPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    state?: string;
    q?: string;
    from?: string;
    to?: string;
  }>;
}) {
  await requirePageSession("order:view");
  const params = await searchParams;
  const page = parsePage(params.page);
  const state = filterOneOf(params.state, ["open", "closed"]);
  const query = filterText(params.q);
  const started = istDayRange(params.from, params.to);
  const active = Boolean(state || query || started);

  const where: Prisma.OrderWhereInput = {
    deletedAt: null,
    AND: [
      state === "open"
        ? { status: "PENDING" }
        : state === "closed"
          ? UNPAID_CHECKOUT_WHERE
          : { OR: [{ status: "PENDING" }, UNPAID_CHECKOUT_WHERE] },
      started ? { placedAt: started } : {},
      query
        ? {
            OR: [
              { orderNumber: { contains: query, mode: "insensitive" } },
              { contactEmail: { contains: query, mode: "insensitive" } },
              { contactPhone: { contains: query.replace(/\s+/g, "") } },
              { customer: { name: { contains: query, mode: "insensitive" } } },
              { customer: { phone: { contains: query.replace(/\s+/g, "") } } },
            ],
          }
        : {},
    ],
  };
  const [fetched, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        customer: { select: { name: true, email: true, phone: true } },
        items: {
          where: { isFree: false },
          select: { productName: true, quantity: true },
          orderBy: { id: "asc" },
        },
      },
      orderBy: [{ placedAt: "desc" }, { id: "desc" }],
      ...pageWindow(page),
    }),
    active ? prisma.order.count({ where }) : Promise.resolve(0),
  ]);
  const { rows, hasNext } = trimPage(fetched);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Abandoned checkouts"
        description="People who started paying but didn't finish. They aren't orders: nothing was charged and their stock went back."
        back={{ href: "/orders", label: "Orders" }}
      />
      <AdminFilterBar pathname="/orders/abandoned" active={active}>
        <FilterSearch
          label="Checkout number, name, email or phone"
          defaultValue={query}
        />
        <FilterSelect
          label="State"
          name="state"
          allLabel="All"
          defaultValue={state}
          options={[
            { value: "open", label: "Still paying" },
            { value: "closed", label: "Not paid" },
          ]}
        />
        <FilterDates label="Started" from={params.from} to={params.to} />
      </AdminFilterBar>
      {active ? <FilterCount total={total} noun="checkouts" /> : null}

      {rows.length === 0 ? (
        <p className="text-onwei-blue/70">
          {active
            ? "No checkouts match these filters."
            : "No abandoned checkouts."}
        </p>
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Checkout</AdminTableHeaderCell>
            <AdminTableHeaderCell>Started</AdminTableHeaderCell>
            <AdminTableHeaderCell>Customer</AdminTableHeaderCell>
            <AdminTableHeaderCell>In the bag</AdminTableHeaderCell>
            <AdminTableHeaderCell>What happened</AdminTableHeaderCell>
            <AdminTableHeaderCell>Value</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {rows.map((row) => (
              <AdminTableRow key={row.id}>
                <AdminTableCell>
                  <Link
                    href={`/orders/${row.id}`}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {row.orderNumber}
                  </Link>
                </AdminTableCell>
                <AdminTableCell className="whitespace-nowrap text-sm">
                  {formatIstDateTime(row.placedAt)}
                </AdminTableCell>
                <AdminTableCell>
                  <div className="flex flex-col">
                    {row.customer.name ? (
                      <span className="font-medium">{row.customer.name}</span>
                    ) : null}
                    {(row.contactEmail ?? row.customer.email) ? (
                      <span className="break-all text-xs text-onwei-blue/80">
                        {row.contactEmail ?? row.customer.email}
                      </span>
                    ) : null}
                    {(row.contactPhone ?? row.customer.phone) ? (
                      <span className="text-xs text-onwei-blue/80">
                        {row.contactPhone ?? row.customer.phone}
                      </span>
                    ) : null}
                  </div>
                </AdminTableCell>
                <AdminTableCell className="text-sm">
                  {row.items
                    .map((item) => `${item.productName} x ${item.quantity}`)
                    .join(", ") || "-"}
                </AdminTableCell>
                <AdminTableCell>
                  {row.status === "PENDING" ? (
                    <AdminBadge tone="active">Still paying</AdminBadge>
                  ) : (
                    <>
                      <AdminBadge tone="pending">Not paid</AdminBadge>
                      {row.cancelReason ? (
                        <span className="mt-1 block max-w-[16rem] text-xs text-onwei-blue/70">
                          {row.cancelReason}
                        </span>
                      ) : null}
                    </>
                  )}
                </AdminTableCell>
                <AdminTableCell className="whitespace-nowrap">
                  {formatInr(row.total)}
                </AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/orders/abandoned"
        page={page}
        hasNext={hasNext}
        params={{ state, q: query, from: params.from, to: params.to }}
      />
    </main>
  );
}
