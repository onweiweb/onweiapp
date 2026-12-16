import Link from "next/link";
import { hasPermission } from "@onwei/auth";
import {
  filterDate,
  filterText,
  formatCurrency,
  istDateOf,
  listCodPayouts,
  listUnpaidCodOrders,
  getStoreSettings,
  readIthinkConfig,
} from "@onwei/core";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import {
  AdminFilterBar,
  AdminPager,
  AdminTabLinks,
  FilterDates,
  FilterSearch,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  EmptyState,
  PageHeader,
} from "../_components/ui";
import { ImportCodButton } from "./_import";
import { CodSettingsForm } from "./_codSettings";

const TABS = [
  { id: "waiting", label: "Not paid yet" },
  { id: "payouts", label: "Payouts" },
] as const;

export default async function CodMoneyPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    page?: string;
    q?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const staff = await requirePageSession("order:view");
  const canImport = hasPermission(staff.permissions, "order:updateStatus");
  const params = await searchParams;
  const tab = params.tab === "payouts" ? "payouts" : "waiting";
  const page = parsePage(params.page);
  const connected = readIthinkConfig() !== null;
  const store = await getStoreSettings();
  const rupees = (paise: number) => paise / 100;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="COD money"
        description="iThink collects cash on delivery (and the rest of part payment orders) and pays it into your bank in payouts. Press Update from iThink to read the payouts of the last 14 days: each cash on delivery order is marked as paid out, and an amount that doesn't match is flagged on the order."
        actions={canImport && connected ? <ImportCodButton /> : undefined}
      />
      <CodSettingsForm
        canManage={hasPermission(staff.permissions, "settings:manage")}
        initial={{
          codEnabled: store.codEnabled,
          codFee: rupees(store.codFee),
          codMinOrder:
            store.codMinOrder === null ? null : rupees(store.codMinOrder),
          codMaxOrder:
            store.codMaxOrder === null ? null : rupees(store.codMaxOrder),
          codPreorderEnabled: store.codPreorderEnabled,
          partCodEnabled: store.partCodEnabled,
          partCodPreorderEnabled: store.partCodPreorderEnabled,
          partCodAdvance: rupees(store.partCodAdvance),
          partCodFee: rupees(store.partCodFee),
        }}
      />
      {!connected ? (
        <p className="text-sm text-onwei-blue/70">
          iThink isn&apos;t connected on this site, so payouts can&apos;t be
          read from here.
        </p>
      ) : null}
      <AdminTabLinks basePath="/cod-money" tabs={TABS} active={tab} />
      {tab === "waiting" ? (
        <Waiting page={page} params={params} />
      ) : (
        <Payouts page={page} params={params} />
      )}
    </main>
  );
}

type Params = { q?: string; from?: string; to?: string };

function readFilters(params: Params) {
  const filters = {
    search: filterText(params.q),
    from: filterDate(params.from),
    to: filterDate(params.to),
  };
  return {
    filters,
    active: Boolean(filters.search || filters.from || filters.to),
  };
}

function CodFilterBar({
  tab,
  label,
  dateLabel,
  filters,
  active,
}: {
  tab: "waiting" | "payouts";
  label: string;
  dateLabel: string;
  filters: { search?: string; from?: string; to?: string };
  active: boolean;
}) {
  return (
    <AdminFilterBar pathname="/cod-money" keep={{ tab }} active={active}>
      <FilterSearch label={label} defaultValue={filters.search} />
      <FilterDates label={dateLabel} from={filters.from} to={filters.to} />
    </AdminFilterBar>
  );
}

async function Waiting({ page, params }: { page: number; params: Params }) {
  const { filters, active } = readFilters(params);
  const { rows, hasNext } = trimPage(
    await listUnpaidCodOrders(pageWindow(page), filters),
  );
  const bar = (
    <CodFilterBar
      tab="waiting"
      label="Order number"
      dateLabel="Delivered"
      filters={filters}
      active={active}
    />
  );
  if (rows.length === 0 && active) {
    return (
      <>
        {bar}
        <EmptyState title="Nothing matches these filters" />
      </>
    );
  }
  if (rows.length === 0 && page === 1) {
    return (
      <EmptyState
        title="Nothing waiting"
        description="Delivered cash on delivery orders show here until iThink pays them out."
      />
    );
  }
  return (
    <>
      {bar}
      <AdminTable>
        <AdminTableHead>
          <AdminTableHeaderCell>Order</AdminTableHeaderCell>
          <AdminTableHeaderCell>Cash collected</AdminTableHeaderCell>
          <AdminTableHeaderCell>Delivered</AdminTableHeaderCell>
          <AdminTableHeaderCell>Waiting</AdminTableHeaderCell>
        </AdminTableHead>
        <tbody>
          {rows.map((r) => (
            <AdminTableRow key={r.id}>
              <AdminTableCell>
                <Link
                  href={`/orders/${r.id}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {r.orderNumber}
                </Link>
              </AdminTableCell>
              <AdminTableCell>{formatCurrency(r.total)}</AdminTableCell>
              <AdminTableCell>
                {r.deliveredAt ? istDateOf(r.deliveredAt) : "Not known"}
              </AdminTableCell>
              <AdminTableCell>
                {r.daysSinceDelivery === null
                  ? ""
                  : `${r.daysSinceDelivery} ${r.daysSinceDelivery === 1 ? "day" : "days"}`}
              </AdminTableCell>
            </AdminTableRow>
          ))}
        </tbody>
      </AdminTable>
      <AdminPager
        pathname="/cod-money"
        page={page}
        hasNext={hasNext}
        params={{
          tab: "waiting",
          q: filters.search,
          from: filters.from,
          to: filters.to,
        }}
      />
    </>
  );
}

async function Payouts({ page, params }: { page: number; params: Params }) {
  const { filters, active } = readFilters(params);
  const { rows, hasNext } = trimPage(
    await listCodPayouts(pageWindow(page), filters),
  );
  const bar = (
    <CodFilterBar
      tab="payouts"
      label="iThink payout number"
      dateLabel="Paid"
      filters={filters}
      active={active}
    />
  );
  if (rows.length === 0 && active) {
    return (
      <>
        {bar}
        <EmptyState title="Nothing matches these filters" />
      </>
    );
  }
  if (rows.length === 0 && page === 1) {
    return (
      <EmptyState
        title="No payouts read yet"
        description="Press Update from iThink to read the last 14 days."
      />
    );
  }
  return (
    <>
      {bar}
      <AdminTable>
        <AdminTableHead>
          <AdminTableHeaderCell>Paid on</AdminTableHeaderCell>
          <AdminTableHeaderCell>iThink payout</AdminTableHeaderCell>
          <AdminTableHeaderCell>Cash collected</AdminTableHeaderCell>
          <AdminTableHeaderCell>Taken off</AdminTableHeaderCell>
          <AdminTableHeaderCell>Paid to you</AdminTableHeaderCell>
          <AdminTableHeaderCell>Orders</AdminTableHeaderCell>
        </AdminTableHead>
        <tbody>
          {rows.map((r) => (
            <AdminTableRow key={r.id}>
              <AdminTableCell>{istDateOf(r.remittanceDate)}</AdminTableCell>
              <AdminTableCell>{r.remittanceId}</AdminTableCell>
              <AdminTableCell>{formatCurrency(r.codGenerated)}</AdminTableCell>
              <AdminTableCell>{formatCurrency(r.deductions)}</AdminTableCell>
              <AdminTableCell className="font-medium">
                {formatCurrency(r.codRemitted)}
              </AdminTableCell>
              <AdminTableCell>{r.orders}</AdminTableCell>
            </AdminTableRow>
          ))}
        </tbody>
      </AdminTable>
      <AdminPager
        pathname="/cod-money"
        page={page}
        hasNext={hasNext}
        params={{
          tab: "payouts",
          q: filters.search,
          from: filters.from,
          to: filters.to,
        }}
      />
    </>
  );
}
