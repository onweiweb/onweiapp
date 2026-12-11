import Link from "next/link";
import {
  filterOneOf,
  filterText,
  formatInr,
  formatIstDate,
  istDayRange,
  REAL_ORDER_WHERE,
} from "@onwei/core";
import { prisma } from "@onwei/database";
import type { Prisma } from "@onwei/database";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import {
  AdminBadge,
  AdminFilterBar,
  AdminPager,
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

// Customers (owner, 2026-12-11): an account is made the first time someone
// signs in (to see Insider prices or pre-order), so most accounts haven't
// bought. "Bought" is the default tab; the rest are on their own tab.

const TABS = [
  { id: "bought", label: "Bought" },
  { id: "browsing", label: "Signed in, not bought yet" },
  { id: "all", label: "All accounts" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** An order that counts as bought: paid or cash on delivery, not cancelled. */
const BOUGHT: Prisma.OrderWhereInput = {
  AND: [REAL_ORDER_WHERE, { status: { not: "CANCELLED" } }],
};

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    q?: string;
    page?: string;
    status?: string;
    from?: string;
    to?: string;
  }>;
}) {
  await requirePageSession("customer:view");
  const params = await searchParams;
  const page = parsePage(params.page);
  const tab: TabId =
    filterOneOf(
      params.tab,
      TABS.map((t) => t.id),
    ) ?? "bought";
  const query = filterText(params.q);
  const status = filterOneOf(params.status, ["ACTIVE", "SUSPENDED"]);
  const joined = istDayRange(params.from, params.to);
  const active = Boolean(query || status || joined);

  const filters: Prisma.CustomerWhereInput = {
    deletedAt: null,
    ...(status ? { status } : {}),
    ...(joined ? { createdAt: joined } : {}),
    ...(query
      ? {
          OR: [
            { email: { contains: query, mode: "insensitive" } },
            { phone: { contains: query.replace(/\s+/g, "") } },
            { name: { contains: query, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const tabWhere = (id: TabId): Prisma.CustomerWhereInput =>
    id === "bought"
      ? { orders: { some: BOUGHT } }
      : id === "browsing"
        ? { orders: { none: BOUGHT } }
        : {};
  const where: Prisma.CustomerWhereInput = { AND: [filters, tabWhere(tab)] };

  const [fetched, total, tabCounts] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...pageWindow(page),
    }),
    active ? prisma.customer.count({ where }) : Promise.resolve(0),
    Promise.all(
      TABS.map((t) =>
        prisma.customer.count({ where: { AND: [filters, tabWhere(t.id)] } }),
      ),
    ),
  ]);
  const { rows: customers, hasNext } = trimPage(fetched);
  const ids = customers.map((c) => c.id);

  // Orders, spend and last order for the customers on this page only.
  const stats = ids.length
    ? await prisma.order.groupBy({
        by: ["customerId"],
        where: { AND: [BOUGHT, { customerId: { in: ids } }] },
        _count: { _all: true },
        _sum: { total: true },
        _max: { placedAt: true },
      })
    : [];
  const statsOf = new Map(stats.map((s) => [s.customerId, s]));

  // Their Insider or waitlist signup: where they first came from, and the
  // Insider ID. Matched by email or phone, like the rest of admin.
  const emails = customers.map((c) => c.email).filter(Boolean) as string[];
  const phones = customers.map((c) => c.phone).filter(Boolean) as string[];
  const signups =
    emails.length || phones.length
      ? await prisma.waitlistEntry.findMany({
          where: {
            OR: [
              ...(emails.length ? [{ email: { in: emails } }] : []),
              ...(phones.length ? [{ phone: { in: phones } }] : []),
            ],
          },
          orderBy: { submittedAt: "asc" },
          select: {
            email: true,
            phone: true,
            utmSource: true,
            referrerHost: true,
            insiderCode: true,
            status: true,
          },
        })
      : [];
  const signupOf = (c: { email: string | null; phone: string | null }) =>
    signups.find(
      (s) =>
        (c.email && s.email === c.email) || (c.phone && s.phone === c.phone),
    );

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Customers"
        description="Everyone with a shop account. An account is made the first time someone signs in, so people who haven't bought are on their own tab."
      />

      <AdminTabLinks
        basePath="/customers"
        active={tab}
        tabs={TABS.map((t, index) => ({
          id: t.id,
          label: `${t.label} (${tabCounts[index] ?? 0})`,
        }))}
      />

      <AdminFilterBar pathname="/customers" keep={{ tab }} active={active}>
        <FilterSearch label="Name, email or phone" defaultValue={query} />
        <FilterSelect
          label="Account"
          name="status"
          allLabel="Any account"
          defaultValue={status}
          options={[
            { value: "ACTIVE", label: "Active" },
            { value: "SUSPENDED", label: "Suspended" },
          ]}
        />
        <FilterDates label="Joined" from={params.from} to={params.to} />
      </AdminFilterBar>
      {active ? <FilterCount total={total} noun="customers" /> : null}

      {customers.length === 0 ? (
        <p className="text-onwei-blue/70">
          {active
            ? "No customers match these filters."
            : tab === "bought"
              ? "No one has bought yet."
              : "No customers here yet."}
        </p>
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Customer</AdminTableHeaderCell>
            <AdminTableHeaderCell>Orders</AdminTableHeaderCell>
            <AdminTableHeaderCell>Total spent</AdminTableHeaderCell>
            <AdminTableHeaderCell>Last order</AdminTableHeaderCell>
            <AdminTableHeaderCell>First came from</AdminTableHeaderCell>
            <AdminTableHeaderCell>Insider</AdminTableHeaderCell>
            <AdminTableHeaderCell>Joined</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {customers.map((customer) => {
              const stat = statsOf.get(customer.id);
              const signup = signupOf(customer);
              const email = customer.email ?? signup?.email ?? null;
              const firstSource =
                signup?.utmSource ?? signup?.referrerHost ?? null;
              return (
                <AdminTableRow key={customer.id}>
                  <AdminTableCell>
                    <Link
                      href={`/customers/${customer.id}`}
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      {customer.name ?? "No name yet"}
                    </Link>
                    {email ? (
                      <span className="block break-all text-xs text-onwei-blue/80">
                        {email}
                      </span>
                    ) : null}
                    {customer.phone ? (
                      <span className="block text-xs text-onwei-blue/80">
                        {customer.phone}
                      </span>
                    ) : null}
                    {customer.status === "SUSPENDED" ? (
                      <span className="mt-1 block">
                        <AdminBadge tone="problem">Suspended</AdminBadge>
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>{stat?._count._all ?? 0}</AdminTableCell>
                  <AdminTableCell className="whitespace-nowrap">
                    {stat?._sum.total ? formatInr(stat._sum.total) : "-"}
                  </AdminTableCell>
                  <AdminTableCell className="whitespace-nowrap">
                    {stat?._max.placedAt
                      ? formatIstDate(stat._max.placedAt)
                      : "-"}
                  </AdminTableCell>
                  <AdminTableCell>
                    {firstSource ?? (signup ? "Direct" : "-")}
                  </AdminTableCell>
                  <AdminTableCell>
                    {signup?.insiderCode && signup.status === "APPROVED" ? (
                      <AdminBadge tone="success">
                        {signup.insiderCode}
                      </AdminBadge>
                    ) : (
                      "-"
                    )}
                  </AdminTableCell>
                  <AdminTableCell className="whitespace-nowrap">
                    {formatIstDate(customer.createdAt)}
                  </AdminTableCell>
                </AdminTableRow>
              );
            })}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/customers"
        page={page}
        hasNext={hasNext}
        params={{
          tab,
          q: query,
          status,
          from: params.from,
          to: params.to,
        }}
      />
    </main>
  );
}
