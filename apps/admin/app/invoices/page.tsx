import Link from "next/link";
import { hasPermission } from "@onwei/auth";
import {
  formatCurrency,
  getInvoiceSettings,
  invoiceBlocker,
  invoiceTotals,
  istDateOf,
  listInvoices,
  listOrdersWaitingForInvoice,
  listProductTaxRows,
} from "@onwei/core";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import { ORDER_STATUS_LABELS } from "../_lib/orderStatusLabels";
import {
  AdminBadge,
  AdminCard,
  AdminFilterBar,
  AdminPager,
  AdminStat,
  AdminTabLinks,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  EmptyState,
  FilterDates,
  FilterSearch,
  FilterSelect,
  LinkButton,
  PageHeader,
} from "../_components/ui";
import { invoiceFilterQuery, invoiceFiltersFrom } from "./_filters";
import { InvoiceSettingsForm } from "./_settings";
import { ProductTaxForm } from "./_products";
import { CheckNowButton, PreviewInvoice } from "./_actions";

const TABS = [
  { id: "invoices", label: "Invoices" },
  { id: "credit", label: "Credit notes" },
  { id: "waiting", label: "Needs a look" },
  { id: "products", label: "HSN and GST per product" },
  { id: "settings", label: "Settings" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const rupees = (value: { toString(): string } | number) =>
  formatCurrency(Math.round(Number(value.toString()) * 100));

const TRIGGER_TEXT = {
  DELIVERED: "when an order is delivered",
  PAID: "when an order is paid (cash on delivery orders when delivered)",
  MANUAL: "only when someone presses Issue invoice on an order",
} as const;

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const staff = await requirePageSession("order:view");
  const canManage = hasPermission(staff.permissions, "invoice:manage");
  const canEditProducts = hasPermission(staff.permissions, "product:update");
  const params = await searchParams;
  const tab: TabId = TABS.some((t) => t.id === params.tab)
    ? (params.tab as TabId)
    : "invoices";
  const settings = await getInvoiceSettings();
  const blocker = invoiceBlocker(settings);

  const status = blocker
    ? `Not set up yet: ${blocker}`
    : !settings.enabled
      ? "Invoices are switched off. Turn them on in Settings."
      : `Invoices are made ${TRIGGER_TEXT[settings.trigger]}${settings.startFrom ? `, for orders from ${istDateOf(settings.startFrom)}` : ""}.`;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Invoices"
        description="GST invoices for orders, and credit notes for refunds on invoiced orders. Each invoice is saved exactly as it was issued, so later changes to products or settings never change it."
        actions={
          canManage && !blocker && settings.enabled ? (
            <CheckNowButton />
          ) : undefined
        }
      />
      <AdminCard
        className={`flex flex-wrap items-center justify-between gap-3 ${blocker || !settings.enabled ? "border-2 border-onwei-black" : ""}`}
      >
        <p className="text-sm text-onwei-blue">{status}</p>
        <PreviewInvoice />
      </AdminCard>
      <AdminTabLinks basePath="/invoices" active={tab} tabs={TABS} />
      {tab === "invoices" || tab === "credit" ? (
        <InvoiceList params={params} />
      ) : tab === "waiting" ? (
        <Waiting blocked={Boolean(blocker) || !settings.enabled} />
      ) : tab === "products" ? (
        <ProductTaxForm
          rows={await listProductTaxRows()}
          canSave={canEditProducts}
        />
      ) : (
        <InvoiceSettingsForm
          canManage={canManage}
          initial={{
            enabled: settings.enabled,
            gstin: settings.gstin ?? "",
            legalName: settings.legalName ?? "",
            address: settings.address ?? "",
            prefix: settings.prefix,
            creditPrefix: settings.creditPrefix,
            defaultHsn: settings.defaultHsn ?? "",
            defaultGstRate:
              settings.defaultGstRate === null
                ? ""
                : String(settings.defaultGstRate),
            trigger: settings.trigger,
            emailInvoice: settings.emailInvoice,
            startFrom: settings.startFrom
              ? new Intl.DateTimeFormat("en-CA", {
                  timeZone: "Asia/Kolkata",
                }).format(settings.startFrom)
              : "",
            footerNote: settings.footerNote ?? "",
            signatory: settings.signatory ?? "",
          }}
          stateName={settings.stateName}
        />
      )}
    </main>
  );
}

async function InvoiceList({
  params,
}: {
  params: Record<string, string | undefined>;
}) {
  const filters = invoiceFiltersFrom(params);
  const credit = filters.type === "CREDIT_NOTE";
  const page = parsePage(params.page);
  const active = Boolean(
    filters.search ||
    filters.supply ||
    filters.warnings ||
    filters.from ||
    filters.to,
  );
  const [fetched, totals] = await Promise.all([
    listInvoices(filters, pageWindow(page)),
    invoiceTotals(filters),
  ]);
  const { rows, hasNext } = trimPage(fetched);
  const query = invoiceFilterQuery(filters);
  const pathname = "/invoices";

  return (
    <>
      <AdminFilterBar
        pathname={pathname}
        keep={{ tab: credit ? "credit" : undefined }}
        active={active}
        actions={
          <span className="flex flex-wrap gap-2 self-end">
            <LinkButton
              variant="secondary"
              href={`/api/invoices/export?${query}`}
              prefetch={false}
            >
              Download CSV
            </LinkButton>
            <LinkButton
              variant="secondary"
              href={`/api/invoices/export?${query}${query ? "&" : ""}kind=hsn`}
              prefetch={false}
            >
              HSN summary CSV
            </LinkButton>
          </span>
        }
      >
        <FilterSearch
          label="Number, order or customer"
          defaultValue={filters.search}
        />
        <FilterSelect
          label="Supply"
          name="supply"
          allLabel="Any state"
          defaultValue={filters.supply}
          options={[
            { value: "same", label: "Same state (CGST + SGST)" },
            { value: "other", label: "Other state (IGST)" },
          ]}
        />
        <FilterSelect
          label="Gaps"
          name="warnings"
          allLabel="All"
          defaultValue={filters.warnings}
          options={[{ value: "yes", label: "Made with a fallback" }]}
        />
        <FilterDates label="Issued" from={filters.from} to={filters.to} />
      </AdminFilterBar>
      <div className="grid gap-3 sm:grid-cols-4">
        <AdminStat
          label={credit ? "Credit notes" : "Invoices"}
          value={totals.count}
        />
        <AdminStat label="Taxable value" value={rupees(totals.taxable)} />
        <AdminStat label="GST" value={rupees(totals.gst)} />
        <AdminStat
          label={credit ? "Total credited" : "Total"}
          value={rupees(totals.total)}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title={
            active
              ? "Nothing matches these filters"
              : credit
                ? "No credit notes yet"
                : "No invoices yet"
          }
          description={
            credit
              ? "A credit note is made when money is refunded on an order that already has an invoice."
              : "Invoices show up here as they are issued."
          }
        />
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Number</AdminTableHeaderCell>
            <AdminTableHeaderCell>Date</AdminTableHeaderCell>
            <AdminTableHeaderCell>Order</AdminTableHeaderCell>
            <AdminTableHeaderCell>Customer</AdminTableHeaderCell>
            <AdminTableHeaderCell>Taxable</AdminTableHeaderCell>
            <AdminTableHeaderCell>GST</AdminTableHeaderCell>
            <AdminTableHeaderCell>Total</AdminTableHeaderCell>
            <AdminTableHeaderCell>Emailed</AdminTableHeaderCell>
            <AdminTableHeaderCell>PDF</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {rows.map((r) => (
              <AdminTableRow key={r.id}>
                <AdminTableCell>
                  <span className="font-mono">{r.number}</span>
                  {r.creditFor ? (
                    <span className="block text-xs text-onwei-blue/60">
                      for {r.creditFor.number}
                    </span>
                  ) : null}
                  {r.warnings.length > 0 ? (
                    <span className="mt-1 block" title={r.warnings.join("\n")}>
                      <AdminBadge tone="pending">
                        {r.warnings.length} fallback
                        {r.warnings.length === 1 ? "" : "s"}
                      </AdminBadge>
                    </span>
                  ) : null}
                </AdminTableCell>
                <AdminTableCell>{istDateOf(r.issuedAt)}</AdminTableCell>
                <AdminTableCell>
                  <Link className="underline" href={`/orders/${r.orderId}`}>
                    {r.order.orderNumber}
                  </Link>
                </AdminTableCell>
                <AdminTableCell>
                  {r.buyerName}
                  <span className="block text-xs text-onwei-blue/60">
                    {r.buyerState ?? "State not known"} ·{" "}
                    {r.interState ? "IGST" : "CGST + SGST"}
                  </span>
                </AdminTableCell>
                <AdminTableCell>{rupees(r.taxableValue)}</AdminTableCell>
                <AdminTableCell>
                  {rupees(Number(r.cgst) + Number(r.sgst) + Number(r.igst))}
                </AdminTableCell>
                <AdminTableCell>{rupees(r.total)}</AdminTableCell>
                <AdminTableCell>
                  {r.emailedAt ? istDateOf(r.emailedAt) : "Not yet"}
                </AdminTableCell>
                <AdminTableCell>
                  <a
                    className="underline"
                    href={`/api/invoices/${r.id}/pdf`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open
                  </a>
                </AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname={pathname}
        page={page}
        hasNext={hasNext}
        params={{
          tab: credit ? "credit" : undefined,
          q: filters.search,
          supply: filters.supply,
          warnings: filters.warnings,
          from: filters.from,
          to: filters.to,
        }}
      />
    </>
  );
}

async function Waiting({ blocked }: { blocked: boolean }) {
  const [{ rows, count }, products] = await Promise.all([
    listOrdersWaitingForInvoice(),
    listProductTaxRows(),
  ]);
  const missing = products.filter(
    (p) => !p.giftOnly && (!p.hsnCode || p.gstRate === null),
  );
  return (
    <div className="flex flex-col gap-6">
      <AdminCard className="flex flex-col gap-3">
        <h2 className="font-display text-sm font-semibold uppercase text-onwei-blue/70">
          Products missing an HSN code or GST rate ({missing.length})
        </h2>
        {missing.length === 0 ? (
          <p className="text-sm text-onwei-blue/70">
            Every product on sale has both. Nice.
          </p>
        ) : (
          <>
            <p className="text-sm text-onwei-blue/70">
              Invoices still go out for these, using the default HSN and rate
              from Settings (or 0% if there&apos;s none), and are marked as made
              with a fallback.
            </p>
            <ul className="flex flex-col gap-1 text-sm">
              {missing.map((p) => (
                <li key={p.id}>
                  <Link className="underline" href={`/products/${p.id}`}>
                    {p.name}
                  </Link>{" "}
                  <span className="text-onwei-blue/60">
                    {[
                      !p.hsnCode ? "no HSN code" : null,
                      p.gstRate === null ? "no GST rate" : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </li>
              ))}
            </ul>
            <LinkButton
              variant="secondary"
              href="/invoices?tab=products"
              className="w-fit"
            >
              Fill them in
            </LinkButton>
          </>
        )}
      </AdminCard>
      <AdminCard className="flex flex-col gap-3">
        <h2 className="font-display text-sm font-semibold uppercase text-onwei-blue/70">
          Orders waiting for an invoice ({count})
        </h2>
        <p className="text-sm text-onwei-blue/70">
          {blocked
            ? "These will get their invoices once invoices are set up and switched on (the daily check, or Check now)."
            : "Orders that reached the point where an invoice is made but don't have one yet. The daily check catches up on them, or open one and press Issue invoice."}
        </p>
        {rows.length === 0 ? (
          <p className="text-sm text-onwei-blue/70">None.</p>
        ) : (
          <AdminTable>
            <AdminTableHead>
              <AdminTableHeaderCell>Order</AdminTableHeaderCell>
              <AdminTableHeaderCell>Placed</AdminTableHeaderCell>
              <AdminTableHeaderCell>Delivered</AdminTableHeaderCell>
              <AdminTableHeaderCell>Status</AdminTableHeaderCell>
              <AdminTableHeaderCell>Total</AdminTableHeaderCell>
            </AdminTableHead>
            <tbody>
              {rows.map((o) => (
                <AdminTableRow key={o.id}>
                  <AdminTableCell>
                    <Link className="underline" href={`/orders/${o.id}`}>
                      {o.orderNumber}
                    </Link>
                  </AdminTableCell>
                  <AdminTableCell>{istDateOf(o.placedAt)}</AdminTableCell>
                  <AdminTableCell>
                    {o.deliveredAt ? istDateOf(o.deliveredAt) : "Not yet"}
                  </AdminTableCell>
                  <AdminTableCell>
                    {ORDER_STATUS_LABELS[o.status]}
                  </AdminTableCell>
                  <AdminTableCell>{rupees(o.total)}</AdminTableCell>
                </AdminTableRow>
              ))}
            </tbody>
          </AdminTable>
        )}
      </AdminCard>
    </div>
  );
}
