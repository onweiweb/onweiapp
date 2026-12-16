import Link from "next/link";
import type { ReactNode } from "react";
import { AnalyticsUnavailableError } from "@onwei/core";
import {
  AdminCard,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
} from "../_components/ui";
import * as report from "./_data";
import type { ReportScope, Timed } from "./_data";
import { formatDuration, formatNumber, formatPercent } from "./_format";
import { hrefFor } from "./_links";

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-[20px] border border-onwei-beige bg-onwei-white px-4 py-3">
      <p className="text-xs text-onwei-blue/70">{label}</p>
      <p className="text-2xl font-semibold leading-tight">{value}</p>
      {hint ? (
        <p className="mt-0.5 text-[11px] leading-snug text-onwei-blue/60">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Section({
  title,
  help,
  children,
}: {
  title: string;
  help?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <div>
        <h2 className="font-display text-base font-semibold uppercase">
          {title}
        </h2>
        {help ? <p className="text-xs text-onwei-blue/70">{help}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function Bar({ fraction }: { fraction: number }) {
  return (
    <div className="h-2 w-full rounded-full bg-onwei-beige">
      <div
        className="h-2 rounded-full bg-onwei-purple"
        style={{ width: `${Math.max(0, Math.min(1, fraction)) * 100}%` }}
      />
    </div>
  );
}

/** Long lists scroll inside their own box instead of stretching the page. */
export function ScrollBox({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`max-h-[18rem] overflow-y-auto pr-1 ${className}`}>
      {children}
    </div>
  );
}

const SHORT_DAY = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
/** "2026-12-11" as "Fri, 11 Dec". */
function shortDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? day : SHORT_DAY.format(date);
}

function unavailableMessage(error: unknown): string {
  if (error instanceof AnalyticsUnavailableError) {
    return error.reason === "NOT_CONFIGURED"
      ? "Visitor tracking isn't connected yet. Add the PostHog project ID and access key in the admin settings on Vercel, then reload this page."
      : "Couldn't load this just now. Wait a minute and reload the page.";
  }
  return "Something went wrong loading this. Reload the page, and if it keeps happening, tell the developer.";
}

function SectionError({ title, error }: { title: string; error: unknown }) {
  return (
    <Section title={title}>
      <AdminCard>
        <p>{unavailableMessage(error)}</p>
      </AdminCard>
    </Section>
  );
}

function fetchedAtLabel(at: number) {
  return new Date(at).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/**
 * Loads one report and shows it, or a plain-language message if PostHog is
 * down, so one failing report never takes the rest of the page with it.
 */
export async function ReportSection<T>({
  title,
  help,
  load,
  children,
}: {
  title: string;
  help?: string | ((fetchedAt: number) => string);
  load: () => Promise<Timed<T>>;
  children: (data: T) => ReactNode;
}) {
  let result: Timed<T>;
  try {
    result = await load();
  } catch (error) {
    return <SectionError title={title} error={error} />;
  }
  return (
    <Section
      title={title}
      help={typeof help === "function" ? help(result.fetchedAt) : help}
    >
      {children(result.data)}
    </Section>
  );
}

/** "09" as "9 am to 10 am". */
function hourLabel(hour: string): string {
  const h = Number(hour);
  const name = (n: number) =>
    n === 0 || n === 24
      ? "12 am"
      : n === 12
        ? "12 pm"
        : n < 12
          ? `${n} am`
          : `${n - 12} pm`;
  return `${name(h)} to ${name(h + 1)}`;
}

export function VisitorsSection({ scope }: { scope: ReportScope }) {
  return (
    <ReportSection
      title="Visitors"
      help={(at) => `Numbers fetched at ${fetchedAtLabel(at)}.`}
      load={async () => {
        const [traffic, engagement, cookies] = await Promise.all([
          report.traffic(scope),
          report.engagement(scope),
          report.cookieChoices(scope),
        ]);
        return {
          data: {
            traffic: traffic.data,
            engagement: engagement.data,
            cookies: cookies.data,
          },
          fetchedAt: Math.min(
            traffic.fetchedAt,
            engagement.fetchedAt,
            cookies.fetchedAt,
          ),
        };
      }}
    >
      {({ traffic, engagement, cookies }) => {
        // One day picked: the bars are hours, otherwise days.
        const hourly = Boolean(scope.day);
        const rows = hourly
          ? (traffic.perHour ?? []).map((h) => ({
              key: h.hour,
              label: hourLabel(h.hour),
              views: h.views,
            }))
          : [...traffic.perDay].reverse().map((d) => ({
              key: d.day,
              label: shortDay(d.day),
              views: d.views,
            }));
        const mostViews = Math.max(...rows.map((x) => x.views), 1);
        return (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Stat
                label="Page views"
                value={formatNumber(traffic.totalViews)}
                hint="Every time a page was opened."
              />
              <Stat
                label="Different people"
                value={formatNumber(traffic.uniqueVisitors)}
                hint="Counted per day without cookies, so someone who comes back on another day counts again."
              />
              <Stat
                label="Visits"
                value={formatNumber(engagement.visits)}
                hint="One visit is one stay on the site."
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Stat
                label="Accepted cookies"
                value={formatNumber(cookies.accepted)}
                hint="Visits where someone tapped Okay on the cookie bar."
              />
              <Stat
                label="Declined cookies"
                value={formatNumber(cookies.declined)}
                hint="Visits where someone tapped Decline. Meta ads can't see these visitors."
              />
              <Stat
                label="Didn't choose"
                value={formatNumber(
                  Math.max(
                    engagement.visits - cookies.accepted - cookies.declined,
                    0,
                  ),
                )}
                hint="Visits that ignored the bar or chose on an earlier visit. Ads still count them, the same as Okay. Counting started on 16 Dec 2026."
              />
            </div>
            {rows.length > 0 ? (
              <AdminCard className="p-4!">
                <p className="mb-2 text-xs text-onwei-blue/70">
                  {hourly
                    ? "Page views each hour (India time)"
                    : "Page views each day (newest first)"}
                </p>
                <ScrollBox className="flex flex-col gap-1">
                  {rows.map((d) => (
                    <div
                      key={d.key}
                      className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-3 text-[13px] tabular-nums"
                    >
                      <span>{d.label}</span>
                      <Bar fraction={d.views / mostViews} />
                      <span className="text-right">
                        {formatNumber(d.views)}
                      </span>
                    </div>
                  ))}
                </ScrollBox>
              </AdminCard>
            ) : (
              <p className="text-onwei-blue/70">
                No visits recorded in this time range yet. Numbers show up
                within a few minutes of someone opening the site.
              </p>
            )}
          </>
        );
      }}
    </ReportSection>
  );
}

export function SourcesSection({ scope }: { scope: ReportScope }) {
  return (
    <ReportSection
      title="Where visitors came from"
      help="Use a tracked link for each place you share the site so it shows up by name. Anything without one shows as Direct or unknown, which includes most WhatsApp shares. Signup rate is signups divided by visits."
      load={() => report.sources(scope)}
    >
      {(sources) => {
        if (sources.length === 0) {
          return (
            <p className="text-onwei-blue/70">
              Nothing yet. Once people arrive, you&apos;ll see where they came
              from here.
            </p>
          );
        }
        const signupsHidden = sources.every((s) => s.signups === null);
        return (
          <>
            {signupsHidden ? (
              <p className="text-sm text-onwei-blue/70">
                Signups aren&apos;t tied to a page, so they&apos;re hidden while
                one page is selected. Pick All pages to see them.
              </p>
            ) : null}
            <AdminTable scroll>
              <AdminTableHead>
                <AdminTableHeaderCell>Source</AdminTableHeaderCell>
                <AdminTableHeaderCell>Campaign</AdminTableHeaderCell>
                <AdminTableHeaderCell>Visits</AdminTableHeaderCell>
                {signupsHidden ? null : (
                  <>
                    <AdminTableHeaderCell>Signups</AdminTableHeaderCell>
                    <AdminTableHeaderCell>Signup rate</AdminTableHeaderCell>
                  </>
                )}
              </AdminTableHead>
              <tbody>
                {sources.map((s) => (
                  <AdminTableRow key={`${s.label}|${s.campaign ?? ""}`}>
                    <AdminTableCell>{s.label}</AdminTableCell>
                    <AdminTableCell>{s.campaign ?? "-"}</AdminTableCell>
                    <AdminTableCell>{formatNumber(s.visits)}</AdminTableCell>
                    {signupsHidden ? null : (
                      <>
                        <AdminTableCell>
                          {formatNumber(s.signups ?? 0)}
                        </AdminTableCell>
                        <AdminTableCell>
                          {s.visits > 0 && s.signupRate !== null
                            ? formatPercent(s.signupRate)
                            : "-"}
                        </AdminTableCell>
                      </>
                    )}
                  </AdminTableRow>
                ))}
              </tbody>
            </AdminTable>
          </>
        );
      }}
    </ReportSection>
  );
}

export function DevicesSection({ scope }: { scope: ReportScope }) {
  return (
    <ReportSection title="Phone or computer" load={() => report.devices(scope)}>
      {(d) => {
        const total = d.phone + d.tablet + d.computer + d.other;
        if (total === 0)
          return <p className="text-onwei-blue/70">No visits yet.</p>;
        return (
          <AdminCard className="flex flex-col gap-2 p-4!">
            {(
              [
                ["Phone", d.phone],
                ["Tablet", d.tablet],
                ["Computer", d.computer],
                ["Other", d.other],
              ] as const
            )
              .filter(([, n]) => n > 0)
              .map(([label, n]) => (
                <div
                  key={label}
                  className="grid grid-cols-[5rem_1fr_3.5rem] items-center gap-3 text-[13px] tabular-nums"
                >
                  <span>{label}</span>
                  <Bar fraction={n / total} />
                  <span className="text-right">{formatPercent(n / total)}</span>
                </div>
              ))}
          </AdminCard>
        );
      }}
    </ReportSection>
  );
}

export function EngagementSection({ scope }: { scope: ReportScope }) {
  return (
    <ReportSection
      title="How people use the site"
      help="A bounce is a visit that opened one page and did nothing else: no scrolling, tapping or typing."
      load={async () => {
        const [engagement, speed] = await Promise.all([
          report.engagement(scope),
          report.pageReady(scope),
        ]);
        return {
          data: { ...engagement.data, speed: speed.data },
          fetchedAt: Math.min(engagement.fetchedAt, speed.fetchedAt),
        };
      }}
    >
      {(e) => (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Stat
            label="Page ready on phones"
            value={
              e.speed.phoneLoads
                ? `${(e.speed.phoneMedianMs / 1000).toFixed(1)}s`
                : "-"
            }
            hint={
              e.speed.phoneLoads
                ? `Typical wait on a phone before a page answers taps. Aim for under 3s. Slowest 1 in 10: ${(e.speed.phoneSlowMs / 1000).toFixed(1)}s. Inside Instagram or Facebook: ${e.speed.inAppMedianMs ? `${(e.speed.inAppMedianMs / 1000).toFixed(1)}s` : "no visits yet"}.`
                : "Typical wait after opening a page on a phone before taps work. Counting started on 16 Dec 2026."
            }
          />
          <Stat label="Bounce rate" value={formatPercent(e.bounceRate)} />
          <Stat
            label="Average time on site"
            value={formatDuration(e.averageSeconds)}
          />
          <Stat label="Pages per visit" value={String(e.pagesPerVisit)} />
          <Stat
            label="How far people scroll"
            value={e.typicalScrollPercent ? `${e.typicalScrollPercent}%` : "-"}
            hint="The typical deepest point reached on a page."
          />
          <Stat
            label="Time to first move"
            value={
              e.typicalSecondsToFirstInteraction
                ? `${e.typicalSecondsToFirstInteraction}s`
                : "-"
            }
            hint="Typical wait before someone scrolls, taps or types."
          />
        </div>
      )}
    </ReportSection>
  );
}

export function TopPagesSection({ scope }: { scope: ReportScope }) {
  return (
    <ReportSection
      title="Most visited pages"
      load={() => report.topPages(scope)}
    >
      {(topPages) =>
        topPages.length === 0 ? (
          <p className="text-onwei-blue/70">No page views yet.</p>
        ) : (
          <AdminTable scroll>
            <AdminTableHead>
              <AdminTableHeaderCell>Page</AdminTableHeaderCell>
              <AdminTableHeaderCell>Views</AdminTableHeaderCell>
              <AdminTableHeaderCell>People</AdminTableHeaderCell>
              <AdminTableHeaderCell>Scrolled halfway</AdminTableHeaderCell>
            </AdminTableHead>
            <tbody>
              {topPages.map((p) => (
                <AdminTableRow key={p.path}>
                  <AdminTableCell>
                    <Link
                      href={hrefFor(scope, undefined, p.path)}
                      className="underline"
                    >
                      {p.path}
                    </Link>
                  </AdminTableCell>
                  <AdminTableCell>{formatNumber(p.views)}</AdminTableCell>
                  <AdminTableCell>{formatNumber(p.visitors)}</AdminTableCell>
                  <AdminTableCell>
                    {formatPercent(p.reachedHalfway)}
                  </AdminTableCell>
                </AdminTableRow>
              ))}
            </tbody>
          </AdminTable>
        )
      }
    </ReportSection>
  );
}

export function FormsSection({ scope }: { scope: ReportScope }) {
  return (
    <ReportSection
      title="Forms"
      help="How many people get through each step, and the field they were on when they gave up."
      load={() => report.forms(scope)}
    >
      {(forms) =>
        forms.length === 0 ? (
          <p className="text-onwei-blue/70">
            No one has started a form in this time range.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {forms.map((form) => (
              <AdminCard key={form.name} className="flex flex-col gap-3 p-4!">
                <p className="text-sm font-semibold capitalize">
                  {form.name} form
                  <span className="ml-2 text-xs font-normal normal-case text-onwei-blue/70">
                    {formatNumber(form.started)} started,{" "}
                    {formatNumber(form.submitted)} finished
                  </span>
                </p>
                <div className="flex flex-col gap-1">
                  {form.steps.map((step) => (
                    <div
                      key={step.label}
                      className="grid grid-cols-[9.5rem_1fr_2.5rem] items-center gap-3 text-[13px] tabular-nums"
                    >
                      <span>{step.label}</span>
                      <Bar fraction={step.people / Math.max(form.started, 1)} />
                      <span className="text-right">
                        {formatNumber(step.people)}
                      </span>
                    </div>
                  ))}
                </div>
                {form.leftAt.length > 0 ? (
                  <div className="text-[13px]">
                    <p className="font-medium">
                      Where people gave up (last field they touched)
                    </p>
                    <ul className="mt-1 list-disc pl-5">
                      {form.leftAt.map((l) => (
                        <li key={l.field}>
                          {l.field}: {formatNumber(l.people)}{" "}
                          {l.people === 1 ? "person" : "people"}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </AdminCard>
            ))}
          </div>
        )
      }
    </ReportSection>
  );
}

export function LocationsSection({ scope }: { scope: ReportScope }) {
  return (
    <ReportSection
      title="Where people are"
      help="Worked out from their internet connection, so it's approximate and sometimes wrong (VPNs, mobile networks)."
      load={() => report.locations(scope)}
    >
      {(locations) => {
        const columns = [
          ["Visitors", locations.visitors],
          ...(locations.signupsHidden
            ? []
            : [["Signups", locations.signups] as const]),
        ] as const;
        return (
          <>
            {locations.signupsHidden ? (
              <p className="text-sm text-onwei-blue/70">
                Signup places aren&apos;t tied to a page, so they&apos;re hidden
                while one page is selected.
              </p>
            ) : null}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {columns.map(([title, rows]) => (
                <AdminCard key={title} className="p-4!">
                  <p className="mb-2 text-sm font-semibold">{title}</p>
                  {rows.length === 0 ? (
                    <p className="text-sm text-onwei-blue/70">Nothing yet.</p>
                  ) : (
                    <ScrollBox>
                      <ul className="flex flex-col gap-1 text-[13px] tabular-nums">
                        {rows.map((r) => (
                          <li
                            key={r.place}
                            className="flex justify-between gap-4"
                          >
                            <span>{r.place}</span>
                            <span>{formatNumber(r.people)}</span>
                          </li>
                        ))}
                      </ul>
                    </ScrollBox>
                  )}
                </AdminCard>
              ))}
            </div>
          </>
        );
      }}
    </ReportSection>
  );
}

const BLOG_SOURCE_LABELS: Record<string, string> = {
  home: "Homepage row",
  waitlist: "Waitlist page row",
  journal: "Blogs page",
  post_more: "More posts under an article",
};

export function BlogSection({ scope }: { scope: ReportScope }) {
  return (
    <ReportSection
      title="Blog posts"
      help="How many people read each post, and where they clicked from. Not affected by the page filter above."
      load={() => report.blog(scope)}
    >
      {(blog) =>
        blog.posts.length === 0 && blog.clicksBySource.length === 0 ? (
          <p className="text-onwei-blue/70">
            No blog visits in this time range.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {blog.posts.length > 0 ? (
              <AdminTable scroll>
                <AdminTableHead>
                  <AdminTableHeaderCell>Post</AdminTableHeaderCell>
                  <AdminTableHeaderCell>Views</AdminTableHeaderCell>
                  <AdminTableHeaderCell>People</AdminTableHeaderCell>
                  <AdminTableHeaderCell>Read most of it</AdminTableHeaderCell>
                </AdminTableHead>
                <tbody>
                  {blog.posts.map((p) => (
                    <AdminTableRow key={p.path}>
                      <AdminTableCell>{p.path}</AdminTableCell>
                      <AdminTableCell>{formatNumber(p.views)}</AdminTableCell>
                      <AdminTableCell>
                        {formatNumber(p.visitors)}
                      </AdminTableCell>
                      <AdminTableCell>
                        {formatPercent(p.readMost)}
                      </AdminTableCell>
                    </AdminTableRow>
                  ))}
                </tbody>
              </AdminTable>
            ) : null}
            {blog.clicksBySource.length > 0 ? (
              <AdminCard className="flex flex-col gap-2 p-4!">
                <p className="text-sm font-semibold">
                  Where people clicked into a post
                </p>
                <ul className="flex flex-col gap-1 text-[13px]">
                  {blog.clicksBySource.map((c) => (
                    <li key={c.source} className="flex justify-between gap-4">
                      <span>{BLOG_SOURCE_LABELS[c.source] ?? c.source}</span>
                      <span className="font-medium">
                        {formatNumber(c.clicks)}
                      </span>
                    </li>
                  ))}
                </ul>
              </AdminCard>
            ) : null}
          </div>
        )
      }
    </ReportSection>
  );
}
