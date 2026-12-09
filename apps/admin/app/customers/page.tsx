import Link from "next/link";
import {
  filterOneOf,
  filterText,
  istDayRange,
  formatIstDate,
} from "@onwei/core";
import { prisma } from "@onwei/database";
import type { Prisma } from "@onwei/database";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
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
  PageHeader,
} from "../_components/ui";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    page?: string;
    status?: string;
    ordered?: string;
    from?: string;
    to?: string;
  }>;
}) {
  await requirePageSession("customer:view");
  const params = await searchParams;
  const page = parsePage(params.page);
  const query = filterText(params.q);
  const status = filterOneOf(params.status, ["ACTIVE", "SUSPENDED"]);
  const ordered = filterOneOf(params.ordered, ["yes", "no"]);
  const joined = istDayRange(params.from, params.to);
  const active = Boolean(query || status || ordered || joined);

  const placedOrder: Prisma.OrderWhereInput = {
    deletedAt: null,
    status: { notIn: ["PENDING", "CANCELLED"] },
  };
  const where: Prisma.CustomerWhereInput = {
    deletedAt: null,
    ...(status ? { status } : {}),
    ...(joined ? { createdAt: joined } : {}),
    ...(ordered === "yes" ? { orders: { some: placedOrder } } : {}),
    ...(ordered === "no" ? { orders: { none: placedOrder } } : {}),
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
  const [fetched, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...pageWindow(page),
    }),
    active ? prisma.customer.count({ where }) : Promise.resolve(0),
  ]);
  const { rows: customers, hasNext } = trimPage(fetched);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Customers"
        description="People who have created an account on the storefront."
      />

      <AdminFilterBar pathname="/customers" active={active}>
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
        <FilterSelect
          label="Orders"
          name="ordered"
          allLabel="With or without orders"
          defaultValue={ordered}
          options={[
            { value: "yes", label: "Has ordered" },
            { value: "no", label: "Never ordered" },
          ]}
        />
        <FilterDates label="Joined" from={params.from} to={params.to} />
      </AdminFilterBar>
      {active ? <FilterCount total={total} noun="customers" /> : null}

      {customers.length === 0 ? (
        <p className="text-onwei-blue/70">
          {active ? "No customers match these filters." : "No customers yet."}
        </p>
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Name</AdminTableHeaderCell>
            <AdminTableHeaderCell>Email</AdminTableHeaderCell>
            <AdminTableHeaderCell>Phone</AdminTableHeaderCell>
            <AdminTableHeaderCell>Status</AdminTableHeaderCell>
            <AdminTableHeaderCell>Joined</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {customers.map((customer) => (
              <AdminTableRow key={customer.id}>
                <AdminTableCell>
                  <Link
                    href={`/customers/${customer.id}`}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {customer.name ?? "-"}
                  </Link>
                </AdminTableCell>
                <AdminTableCell>{customer.email ?? "-"}</AdminTableCell>
                <AdminTableCell>{customer.phone ?? "-"}</AdminTableCell>
                <AdminTableCell>
                  <AdminBadge
                    tone={customer.status === "ACTIVE" ? "success" : "problem"}
                  >
                    {customer.status === "ACTIVE" ? "Active" : "Suspended"}
                  </AdminBadge>
                </AdminTableCell>
                <AdminTableCell>
                  {formatIstDate(customer.createdAt)}
                </AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/customers"
        page={page}
        hasNext={hasNext}
        params={{
          q: query,
          status,
          ordered,
          from: params.from,
          to: params.to,
        }}
      />
    </main>
  );
}
