import { LinkButton, PageHeader } from "../_components/ui";
import { Suspense } from "react";
import {
  PAGE_TYPES,
  type AnalyticsRangeDays,
  type PageFilter,
} from "@onwei/core";
import {
  AnalyticsShell,
  FilterLink,
  RefreshButton,
  ReportArea,
} from "./_shell";
import { SectionSkeleton } from "./_skeleton";
import { requirePageSession } from "../_lib/requirePageSession";
import { hrefFor, shopHref } from "./_links";
import {
  FunnelSection,
  JourneysSection,
  ProductsSection,
  SalesBySourceSection,
} from "./_shopSections";
import {
  DevicesSection,
  EngagementSection,
  FormsSection,
  LocationsSection,
  SourcesSection,
  TopPagesSection,
  BlogSection,
  VisitorsSection,
} from "./_sections";

const RANGES: { days: AnalyticsRangeDays; label: string }[] = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
  { days: 90, label: "Last 90 days" },
];

function parseDays(value: string | undefined): AnalyticsRangeDays {
  return value === "30" ? 30 : value === "90" ? 90 : 7;
}

function parsePage(
  type: string | undefined,
  path: string | undefined,
): PageFilter {
  if (path?.startsWith("/")) return { kind: "path", value: path.slice(0, 200) };
  if (type && PAGE_TYPES.some((p) => p.value === type))
    return { kind: "pageType", value: type };
  return { kind: "all" };
}

function timeNow() {
  return new Date().toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

// Cold loads run about 9 PostHog queries that take several seconds each.
export const maxDuration = 30;

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    days?: string;
    type?: string;
    path?: string;
    view?: string;
    split?: string;
  }>;
}) {
  await requirePageSession("waitlist:view");
  const params = await searchParams;
  const days = parseDays(params.days);
  const page = parsePage(params.type, params.path);
  // Shop and journeys (owner, 2026-12-11) sits beside the visitor reports.
  const shopView = params.view === "shop";
  const split =
    params.split === "device" || params.split === "source"
      ? params.split
      : "none";

  const ownHost = (() => {
    try {
      return process.env.NEXT_PUBLIC_SITE_URL
        ? new URL(process.env.NEXT_PUBLIC_SITE_URL).hostname
        : null;
    } catch {
      return null;
    }
  })();
  const scope = { days, page, ownHost };
  const scopeKey = JSON.stringify([days, page]);

  const activeType = page.kind === "pageType" ? page.value : undefined;

  return (
    <AnalyticsShell>
      <main className="flex flex-col gap-5">
        <PageHeader
          title="Visitors and engagement"
          description="Who visits the site, where they come from, and what they do."
          actions={
            <LinkButton href="/analytics/links" variant="secondary">
              Make a tracked link
            </LinkButton>
          }
        />

        <nav
          aria-label="Reports"
          className="flex gap-1 border-b border-onwei-blue/10"
        >
          {[
            { label: "Visitors", href: hrefFor(days), current: !shopView },
            {
              label: "Shop and journeys",
              href: shopHref(days),
              current: shopView,
            },
          ].map((tab) => (
            <FilterLink
              key={tab.label}
              href={tab.href}
              current={tab.current}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab.current ? "border-onwei-blue text-onwei-blue" : "border-transparent text-onwei-blue/60"}`}
            >
              {tab.label}
            </FilterLink>
          ))}
        </nav>

        {/* Filters: time range and Refresh on one line, pages below. */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Time range" className="flex flex-wrap gap-1.5">
              {RANGES.map((r) => (
                <FilterLink
                  key={r.days}
                  href={
                    shopView
                      ? shopHref(r.days, split)
                      : hrefFor(r.days, activeType)
                  }
                  current={r.days === days}
                  className={`flex items-center gap-2 rounded-[30px] px-3 py-1 text-[13px] ${r.days === days ? "bg-onwei-blue text-onwei-beige" : "border border-onwei-blue/25"}`}
                >
                  {r.label}
                </FilterLink>
              ))}
            </nav>
            <span
              className="text-xs text-onwei-blue/60"
              data-testid="analytics-showing"
            >
              Showing{" "}
              {shopView
                ? "the shop"
                : page.kind === "path"
                  ? page.value
                  : (PAGE_TYPES.find((p) => p.value === activeType)?.label ??
                    "all pages")}
              , last {days} days. Page loaded at {timeNow()}.
            </span>
            <div className="ml-auto flex items-center gap-2">
              <RefreshButton />
            </div>
          </div>
          <nav
            aria-label="Which pages"
            className={`flex flex-wrap gap-1.5 ${shopView ? "hidden" : ""}`}
          >
            {[{ value: undefined, label: "All pages" }, ...PAGE_TYPES].map(
              (p) => {
                const active = page.kind !== "path" && p.value === activeType;
                return (
                  <FilterLink
                    key={p.value ?? "all"}
                    href={hrefFor(days, p.value)}
                    current={active}
                    className={`flex items-center gap-2 rounded-[30px] px-3 py-1 text-[13px] ${active ? "bg-onwei-purple text-onwei-white" : "border border-onwei-blue/25"}`}
                  >
                    {p.label}
                  </FilterLink>
                );
              },
            )}
            {page.kind === "path" ? (
              <span className="rounded-[30px] px-3 py-1 text-[13px] bg-onwei-purple text-onwei-white">
                Only {page.value}
              </span>
            ) : null}
          </nav>
        </div>

        <ReportArea>
          {/* The key is on this wrapper, not on each Suspense: keyed boundaries
              left the previous filter's sections on screen next to the new ones. */}
          {shopView ? (
            <div key={`${scopeKey}-${split}`} className="flex flex-col gap-6">
              <Suspense fallback={<SectionSkeleton title="Shop funnel" />}>
                <FunnelSection scope={scope} split={split} />
              </Suspense>
              <Suspense fallback={<SectionSkeleton title="Sales by source" />}>
                <SalesBySourceSection scope={scope} />
              </Suspense>
              <Suspense fallback={<SectionSkeleton title="Journeys" />}>
                <JourneysSection scope={scope} />
              </Suspense>
              <Suspense fallback={<SectionSkeleton title="Products" />}>
                <ProductsSection scope={scope} />
              </Suspense>
            </div>
          ) : (
            // Two columns on wide screens: the long reports span both, the
            // shorter ones sit side by side.
            <div
              key={scopeKey}
              className="grid grid-cols-1 gap-x-5 gap-y-6 xl:grid-cols-2"
            >
              <div className="min-w-0 xl:col-span-2">
                <Suspense fallback={<SectionSkeleton title="Visitors" />}>
                  <VisitorsSection scope={scope} />
                </Suspense>
              </div>
              <div className="min-w-0">
                <Suspense
                  fallback={
                    <SectionSkeleton title="Where visitors came from" />
                  }
                >
                  <SourcesSection scope={scope} />
                </Suspense>
              </div>
              <div className="min-w-0">
                <Suspense
                  fallback={<SectionSkeleton title="Phone or computer" />}
                >
                  <DevicesSection scope={scope} />
                </Suspense>
              </div>
              <div className="min-w-0 xl:col-span-2">
                <Suspense
                  fallback={<SectionSkeleton title="How people use the site" />}
                >
                  <EngagementSection scope={scope} />
                </Suspense>
              </div>
              <div className="min-w-0">
                <Suspense
                  fallback={<SectionSkeleton title="Most visited pages" />}
                >
                  <TopPagesSection scope={scope} />
                </Suspense>
              </div>
              <div className="min-w-0">
                <Suspense fallback={<SectionSkeleton title="Blog posts" />}>
                  <BlogSection scope={scope} />
                </Suspense>
              </div>
              <div className="min-w-0 xl:col-span-2">
                <Suspense fallback={<SectionSkeleton title="Forms" />}>
                  <FormsSection scope={scope} />
                </Suspense>
              </div>
              <div className="min-w-0 xl:col-span-2">
                <Suspense
                  fallback={<SectionSkeleton title="Where people are" />}
                >
                  <LocationsSection scope={scope} />
                </Suspense>
              </div>
            </div>
          )}
        </ReportArea>
      </main>
    </AnalyticsShell>
  );
}
