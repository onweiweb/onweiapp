import Link from "next/link";
import { prisma } from "@onwei/database";
import {
  formatInr,
  getProductSales,
  getSalesBySource,
  type FunnelGroup,
} from "@onwei/core";
import {
  AdminCard,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
} from "../_components/ui";
import * as report from "./_data";
import type { ReportScope } from "./_data";
import { formatNumber, formatPercent } from "./_format";
import { Bar, ReportSection, ScrollBox, Section } from "./_sections";
import { shopHref } from "./_links";

// The "Shop and journeys" view of Visitors (owner, 2026-12-11): the shop
// funnel, the paths people take, products and sales by source. Visits come
// from PostHog; orders and money come from our own database.

const SPLITS = [
  { id: "none", label: "All visits" },
  { id: "device", label: "Phone or computer" },
  { id: "source", label: "Where they came from" },
] as const;

function FunnelCard({ group }: { group: FunnelGroup }) {
  const top = Math.max(group.steps[0]?.visits ?? 0, 1);
  return (
    <AdminCard className="flex flex-col gap-1.5 p-4!">
      <p className="text-sm font-semibold capitalize">{group.group}</p>
      {group.steps.map((step, index) => {
        const previous = index > 0 ? group.steps[index - 1]!.visits : null;
        const kept = previous && previous > 0 ? step.visits / previous : null;
        return (
          <div
            key={step.label}
            className="grid grid-cols-[9rem_1fr_3rem_5.5rem] items-center gap-3 text-[13px] tabular-nums"
          >
            <span>{step.label}</span>
            <Bar fraction={step.visits / top} />
            <span className="text-right font-medium">
              {formatNumber(step.visits)}
            </span>
            <span className="text-right text-xs text-onwei-blue/70">
              {kept === null ? "" : `${formatPercent(kept)} went on`}
            </span>
          </div>
        );
      })}
    </AdminCard>
  );
}

export function FunnelSection({
  scope,
  split,
}: {
  scope: ReportScope;
  split: "none" | "device" | "source";
}) {
  const load =
    split === "device"
      ? report.funnelDevice
      : split === "source"
        ? report.funnelSource
        : report.funnelAll;
  return (
    <ReportSection
      title="Shop funnel"
      help="How many visits reached each step, and how many of those went on to the next. A visit is one stay on the site."
      load={() => load(scope)}
    >
      {(groups) => (
        <div className="flex flex-col gap-3">
          <nav aria-label="Split the funnel" className="flex flex-wrap gap-1.5">
            {SPLITS.map((option) => (
              <Link
                key={option.id}
                href={shopHref(scope.days, option.id)}
                className={`rounded-[30px] px-3 py-1 text-[13px] ${option.id === split ? "bg-onwei-blue text-onwei-beige" : "border border-onwei-blue/25"}`}
              >
                {option.label}
              </Link>
            ))}
          </nav>
          {groups.length === 0 ? (
            <p className="text-onwei-blue/70">No visits in this time range.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {groups.map((group) => (
                <FunnelCard key={group.group} group={group} />
              ))}
            </div>
          )}
        </div>
      )}
    </ReportSection>
  );
}

function PathTable({
  rows,
  empty,
}: {
  rows: { path: string; visits: number }[];
  empty: string;
}) {
  if (rows.length === 0) return <p className="text-onwei-blue/70">{empty}</p>;
  return (
    <AdminTable scroll>
      <AdminTableHead>
        <AdminTableHeaderCell>Pages, in order</AdminTableHeaderCell>
        <AdminTableHeaderCell>Visits</AdminTableHeaderCell>
      </AdminTableHead>
      <tbody>
        {rows.map((row) => (
          <AdminTableRow key={row.path}>
            <AdminTableCell className="capitalize">{row.path}</AdminTableCell>
            <AdminTableCell>{formatNumber(row.visits)}</AdminTableCell>
          </AdminTableRow>
        ))}
      </tbody>
    </AdminTable>
  );
}

export function JourneysSection({ scope }: { scope: ReportScope }) {
  return (
    <ReportSection
      title="Journeys"
      help="The first five pages of each visit, with repeats in a row merged (home > collection > product). Visitors aren't followed across days: no cookies."
      load={() => report.journeys(scope)}
    >
      {(data) => (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-sm font-medium">Most common paths</p>
            <PathTable
              rows={data.paths}
              empty="No visits in this time range."
            />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-sm font-medium">
              Paths of visits that added to the bag
            </p>
            <PathTable
              rows={data.shopperPaths}
              empty="No one added to the bag in this time range."
            />
          </div>
          <div className="flex flex-col gap-2 xl:col-span-2">
            <p className="text-sm font-medium">
              Where visits ended (the last page)
            </p>
            <ScrollBox className="flex flex-col gap-1">
              {data.exits.map((exit) => (
                <div
                  key={exit.page}
                  className="grid grid-cols-[12rem_1fr_3rem] items-center gap-3 text-[13px] tabular-nums"
                >
                  <span className="truncate">{exit.page}</span>
                  <Bar
                    fraction={
                      exit.visits / Math.max(data.exits[0]?.visits ?? 1, 1)
                    }
                  />
                  <span className="text-right">
                    {formatNumber(exit.visits)}
                  </span>
                </div>
              ))}
            </ScrollBox>
          </div>
        </div>
      )}
    </ReportSection>
  );
}

export async function ProductsSection({ scope }: { scope: ReportScope }) {
  // Product names for the rows, including products that haven't sold (the
  // visit numbers only carry the web address name, like "onwei-flow-hot-shot").
  const [sales, products] = await Promise.all([
    getProductSales(scope.days).catch(() => []),
    prisma.product
      .findMany({ select: { slug: true, name: true } })
      .catch(() => []),
  ]);
  const nameOf = new Map(products.map((p) => [p.slug, p.name]));
  return (
    <ReportSection
      title="Products"
      help="Visits that viewed each product and added it to the bag, and what actually sold (cancelled orders and free gifts left out)."
      load={() => report.productInterest(scope)}
    >
      {(interest) => {
        const slugs = [
          ...new Set([
            ...interest.map((r) => r.slug),
            ...sales.map((r) => r.slug),
          ]),
        ];
        if (slugs.length === 0)
          return (
            <p className="text-onwei-blue/70">
              No product activity in this time range.
            </p>
          );
        return (
          <AdminTable scroll>
            <AdminTableHead>
              <AdminTableHeaderCell>Product</AdminTableHeaderCell>
              <AdminTableHeaderCell>Viewed</AdminTableHeaderCell>
              <AdminTableHeaderCell>Added to bag</AdminTableHeaderCell>
              <AdminTableHeaderCell>Add rate</AdminTableHeaderCell>
              <AdminTableHeaderCell>Sold</AdminTableHeaderCell>
              <AdminTableHeaderCell>Revenue</AdminTableHeaderCell>
            </AdminTableHead>
            <tbody>
              {slugs.map((slug) => {
                const seen = interest.find((r) => r.slug === slug);
                const sold = sales.find((r) => r.slug === slug);
                return (
                  <AdminTableRow key={slug}>
                    <AdminTableCell>
                      {sold?.name ?? nameOf.get(slug) ?? slug}
                    </AdminTableCell>
                    <AdminTableCell>
                      {formatNumber(seen?.views ?? 0)}
                    </AdminTableCell>
                    <AdminTableCell>
                      {formatNumber(seen?.bagAdds ?? 0)}
                    </AdminTableCell>
                    <AdminTableCell>
                      {seen?.views
                        ? formatPercent(seen.bagAdds / seen.views)
                        : "-"}
                    </AdminTableCell>
                    <AdminTableCell>
                      {formatNumber(sold?.units ?? 0)}
                    </AdminTableCell>
                    <AdminTableCell>
                      {formatInr(sold?.revenue ?? 0)}
                    </AdminTableCell>
                  </AdminTableRow>
                );
              })}
            </tbody>
          </AdminTable>
        );
      }}
    </ReportSection>
  );
}

export async function SalesBySourceSection({ scope }: { scope: ReportScope }) {
  let sales: Awaited<ReturnType<typeof getSalesBySource>>;
  try {
    sales = await getSalesBySource(scope.days);
  } catch {
    return (
      <Section title="Sales by source">
        <AdminCard>
          <p>Couldn&apos;t load sales just now. Reload the page.</p>
        </AdminCard>
      </Section>
    );
  }
  return (
    <ReportSection
      title="Sales by source"
      help="Orders and money by where shoppers came from, next to visits from the same place. Use it to see which ads and posts bring sales, not just clicks."
      load={() => report.visitsBySource(scope)}
    >
      {(visits) => {
        const visitsOf = (source: string) =>
          visits
            .filter((v) => v.source.toLowerCase() === source.toLowerCase())
            .reduce((n, v) => n + v.visits, 0);
        return (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2">
              <p className="text-sm font-medium">The visit they bought on</p>
              {sales.lastVisit.length === 0 ? (
                <p className="text-onwei-blue/70">
                  No orders with a recorded source yet. Sources are saved on
                  orders placed from 11 Dec 2026.
                </p>
              ) : (
                <AdminTable scroll>
                  <AdminTableHead>
                    <AdminTableHeaderCell>Source</AdminTableHeaderCell>
                    <AdminTableHeaderCell>Visits</AdminTableHeaderCell>
                    <AdminTableHeaderCell>Orders</AdminTableHeaderCell>
                    <AdminTableHeaderCell>
                      Visits that bought
                    </AdminTableHeaderCell>
                    <AdminTableHeaderCell>Revenue</AdminTableHeaderCell>
                    <AdminTableHeaderCell>Average order</AdminTableHeaderCell>
                  </AdminTableHead>
                  <tbody>
                    {sales.lastVisit.map((row) => {
                      const v = visitsOf(row.source);
                      return (
                        <AdminTableRow key={row.source}>
                          <AdminTableCell>{row.source}</AdminTableCell>
                          <AdminTableCell>
                            {v ? formatNumber(v) : "-"}
                          </AdminTableCell>
                          <AdminTableCell>
                            {formatNumber(row.orders)}
                          </AdminTableCell>
                          <AdminTableCell>
                            {v ? formatPercent(row.orders / v) : "-"}
                          </AdminTableCell>
                          <AdminTableCell>
                            {formatInr(row.revenue)}
                          </AdminTableCell>
                          <AdminTableCell>
                            {formatInr(Math.round(row.revenue / row.orders))}
                          </AdminTableCell>
                        </AdminTableRow>
                      );
                    })}
                  </tbody>
                </AdminTable>
              )}
              {sales.unrecorded > 0 ? (
                <p className="text-xs text-onwei-blue/70">
                  {sales.unrecorded} order{sales.unrecorded === 1 ? "" : "s"} in
                  this range were placed before sources were saved, so they
                  aren&apos;t in this table.
                </p>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <p className="text-sm font-medium">
                Where Insiders first came from (their signup)
              </p>
              {sales.firstSignup.length === 0 ? (
                <p className="text-onwei-blue/70">
                  No orders from signed-up Insiders in this time range.
                </p>
              ) : (
                <AdminTable scroll>
                  <AdminTableHead>
                    <AdminTableHeaderCell>First came from</AdminTableHeaderCell>
                    <AdminTableHeaderCell>Orders</AdminTableHeaderCell>
                    <AdminTableHeaderCell>Revenue</AdminTableHeaderCell>
                  </AdminTableHead>
                  <tbody>
                    {sales.firstSignup.map((row) => (
                      <AdminTableRow key={row.source}>
                        <AdminTableCell>{row.source}</AdminTableCell>
                        <AdminTableCell>
                          {formatNumber(row.orders)}
                        </AdminTableCell>
                        <AdminTableCell>
                          {formatInr(row.revenue)}
                        </AdminTableCell>
                      </AdminTableRow>
                    ))}
                  </tbody>
                </AdminTable>
              )}
            </div>
          </div>
        );
      }}
    </ReportSection>
  );
}
