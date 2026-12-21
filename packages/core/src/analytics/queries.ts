import { prisma } from "@onwei/database";
import {
  readPosthogConfig,
  runHogql,
  type HogqlRow,
  type HogqlValue,
  type PosthogConfig,
} from "./posthogClient";
import { slugifyUtmValue } from "./attribution";
import { describeSource } from "./sourceLabels";

import { hogqlTime, rangeWindow, type AnalyticsRangeDays } from "./range";

export type { AnalyticsRangeDays } from "./range";

/** Which pages a report covers. */
export type PageFilter =
  | { kind: "all" }
  | { kind: "pageType"; value: string }
  | { kind: "path"; value: string };

export interface AnalyticsQueryOptions {
  days: AnalyticsRangeDays;
  /** One day in India time ("2026-12-16"); wins over `days`. */
  day?: string | null;
  page?: PageFilter;
  config?: PosthogConfig | null;
  fetchImpl?: typeof fetch;
  /** The storefront host, so visits from our own pages are not counted as a source. */
  ownHost?: string | null;
}

// Mirrors apps/web/lib/analytics/pageType.ts.
export const PAGE_TYPES: readonly { value: string; label: string }[] = [
  { value: "waitlist", label: "Waitlist page" },
  { value: "home", label: "Homepage" },
  { value: "collection", label: "Collection pages" },
  { value: "product", label: "Product pages" },
  { value: "about", label: "About page" },
  { value: "journal", label: "Journal" },
];

interface Scope {
  where: string;
  values: Record<string, HogqlValue>;
  run: (q: string, v?: Record<string, HogqlValue>) => Promise<HogqlRow[]>;
}

function scopeFor(opts: AnalyticsQueryOptions): Scope {
  const config = opts.config === undefined ? readPosthogConfig() : opts.config;
  const values: Record<string, HogqlValue> = {
    env: config?.environment ?? "production",
  };
  let where: string;
  if (opts.day) {
    const { from, to } = rangeWindow(opts);
    values.range_from = hogqlTime(from);
    values.range_to = hogqlTime(to);
    where =
      "properties.environment = {env} AND timestamp >= toDateTime({range_from}, 'UTC') AND timestamp < toDateTime({range_to}, 'UTC')";
  } else {
    where = `properties.environment = {env} AND timestamp >= now() - INTERVAL ${opts.days} DAY`;
  }
  const page = opts.page ?? { kind: "all" };
  if (page.kind === "pageType") {
    values.page_type = page.value;
    where += " AND properties.page_type = {page_type}";
  } else if (page.kind === "path") {
    values.path = page.value;
    where += " AND properties.$pathname = {path}";
  }
  return {
    where,
    values,
    run: (q, v = {}) =>
      runHogql(q, { ...values, ...v }, { config, fetchImpl: opts.fetchImpl }),
  };
}

const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v : null;

// ---------------------------------------------------------------- traffic

export interface TrafficSummary {
  totalViews: number;
  uniqueVisitors: number;
  perDay: { day: string; views: number; visitors: number }[];
  /** One day picked: views per hour in India time ("09" for 9 to 10 am). */
  perHour: { hour: string; views: number; visitors: number }[];
}

export function getTrafficSummary(
  opts: AnalyticsQueryOptions,
): Promise<TrafficSummary> {
  const s = scopeFor(opts);
  return (async () => {
    const [totals, perDay, perHour] = await Promise.all([
      s.run(
        `SELECT count() AS views, uniq(distinct_id) AS visitors
         FROM events WHERE event = '$pageview' AND ${s.where}`,
      ),
      s.run(
        `SELECT toString(toDate(toTimeZone(timestamp, 'Asia/Kolkata'))) AS day, count() AS views, uniq(distinct_id) AS visitors
         FROM events WHERE event = '$pageview' AND ${s.where}
         GROUP BY day ORDER BY day`,
      ),
      opts.day
        ? s.run(
            `SELECT leftPad(toString(toHour(toTimeZone(timestamp, 'Asia/Kolkata'))), 2, '0') AS hour, count() AS views, uniq(distinct_id) AS visitors
         FROM events WHERE event = '$pageview' AND ${s.where}
         GROUP BY hour ORDER BY hour`,
          )
        : Promise.resolve([]),
    ]);
    return {
      totalViews: num(totals[0]?.[0]),
      uniqueVisitors: num(totals[0]?.[1]),
      perDay: perDay.map((r) => ({
        day: String(r[0]),
        views: num(r[1]),
        visitors: num(r[2]),
      })),
      perHour: perHour.map((r) => ({
        hour: String(r[0]),
        views: num(r[1]),
        visitors: num(r[2]),
      })),
    };
  })();
}

// ---------------------------------------------------------------- sources

export interface SourceRow {
  label: string;
  /** The campaign name from the tracked link, or null when there is none. */
  campaign: string | null;
  visits: number;
  /** Null when a page filter is on: signups are not tied to a page. */
  signups: number | null;
  /** Signups divided by visits, 0 to 1. Null when signups is null. */
  signupRate: number | null;
}

interface RawSource {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrerHost: string | null;
  count: number;
}

const KEY_SEPARATOR = "\u0000";

// Counts per (source label, campaign). A campaign only means something on a
// tracked link, so visits that arrived without a UTM source have none.
function mergeSources(
  raws: RawSource[],
  ownHost: string | null | undefined,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of raws) {
    // Signups are stored as slugs. Visits carry whatever was in the link, so
    // "Instagram" and "instagram" must land in the same row.
    const slug = (v: string | null) => (v ? slugifyUtmValue(v) || null : null);
    const utmSource = slug(r.utmSource);
    const label = describeSource({
      ...r,
      utmSource,
      utmMedium: slug(r.utmMedium),
      ownHost,
    });
    const campaign = utmSource ? (slug(r.utmCampaign) ?? "") : "";
    const key = `${label}${KEY_SEPARATOR}${campaign}`;
    out.set(key, (out.get(key) ?? 0) + r.count);
  }
  return out;
}

export function getSourceBreakdown(
  opts: AnalyticsQueryOptions,
): Promise<SourceRow[]> {
  const s = scopeFor(opts);
  return (async () => {
    const { from, to } = rangeWindow(opts);
    // Signups are not tied to a page, so with a page filter on they would be
    // compared against only part of the visits.
    const signupsApply = (opts.page ?? { kind: "all" }).kind === "all";
    const [visitRows, signupGroups] = await Promise.all([
      s.run(
        `SELECT properties.ft_utm_source, properties.ft_utm_medium, properties.ft_utm_campaign,
                properties.ft_referrer_host, uniq(properties.visit_id) AS visits
         FROM events WHERE event = '$pageview' AND ${s.where}
         GROUP BY 1, 2, 3, 4`,
      ),
      signupsApply
        ? prisma.waitlistEntry.groupBy({
            by: ["utmSource", "utmMedium", "utmCampaign", "referrerHost"],
            where: { submittedAt: { gte: from, lt: to } },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const visits = mergeSources(
      visitRows.map((r) => ({
        utmSource: str(r[0]),
        utmMedium: str(r[1]),
        utmCampaign: str(r[2]),
        referrerHost: str(r[3]),
        count: num(r[4]),
      })),
      opts.ownHost,
    );
    const signups = mergeSources(
      signupGroups.map((g) => ({
        utmSource: g.utmSource,
        utmMedium: g.utmMedium,
        utmCampaign: g.utmCampaign,
        referrerHost: g.referrerHost,
        count: g._count._all,
      })),
      opts.ownHost,
    );

    const keys = new Set([...visits.keys(), ...signups.keys()]);
    return [...keys]
      .map((key) => {
        const [label = "", campaign = ""] = key.split(KEY_SEPARATOR);
        const v = visits.get(key) ?? 0;
        const su = signupsApply ? (signups.get(key) ?? 0) : null;
        return {
          label,
          campaign: campaign || null,
          visits: v,
          signups: su,
          signupRate: su === null ? null : v > 0 ? Math.min(su / v, 1) : 0,
        };
      })
      .sort(
        (a, b) => b.visits - a.visits || (b.signups ?? 0) - (a.signups ?? 0),
      );
  })();
}

// ----------------------------------------------------------------- device

export interface DeviceSplit {
  phone: number;
  tablet: number;
  computer: number;
  other: number;
}

export function getDeviceSplit(
  opts: AnalyticsQueryOptions,
): Promise<DeviceSplit> {
  const s = scopeFor(opts);
  return (async () => {
    const rows = await s.run(
      `SELECT properties.$device_type AS device, uniq(properties.visit_id) AS visits
       FROM events WHERE event = '$pageview' AND ${s.where}
       GROUP BY device`,
    );
    const split: DeviceSplit = { phone: 0, tablet: 0, computer: 0, other: 0 };
    for (const r of rows) {
      const device = String(r[0] ?? "").toLowerCase();
      const n = num(r[1]);
      if (device === "mobile") split.phone += n;
      else if (device === "tablet") split.tablet += n;
      else if (device === "desktop") split.computer += n;
      else split.other += n;
    }
    return split;
  })();
}

// ------------------------------------------------------------- engagement

export interface EngagementSummary {
  visits: number;
  /** Visits that looked at one page and never scrolled, tapped or typed. 0 to 1. */
  bounceRate: number;
  averageSeconds: number;
  pagesPerVisit: number;
  /** Typical (median) deepest point reached, percent of the page, 0 when unknown. */
  typicalScrollPercent: number;
  /** Typical (median) seconds from page load to the first tap, key press or scroll. */
  typicalSecondsToFirstInteraction: number;
}

export function getEngagement(
  opts: AnalyticsQueryOptions,
): Promise<EngagementSummary> {
  const s = scopeFor(opts);
  return (async () => {
    const rows = await s.run(
      `SELECT count() AS visits,
              countIf(pv <= 1 AND interactions = 0) AS bounced,
              avg(duration) AS avg_duration,
              avg(pv) AS pages,
              quantileIf(0.5)(max_scroll, max_scroll > 0) AS scroll_median,
              quantileIf(0.5)(first_ms, first_ms > 0) AS first_median
       FROM (
         SELECT properties.visit_id AS sid,
                countIf(event = '$pageview') AS pv,
                countIf(event = 'first_interaction') AS interactions,
                dateDiff('second', min(timestamp), max(timestamp)) AS duration,
                maxIf(toFloat(properties.depth), event = 'scroll_depth') AS max_scroll,
                minIf(toFloat(properties.ms), event = 'first_interaction') AS first_ms
         FROM events
         WHERE ${s.where} AND properties.visit_id != ''
         GROUP BY sid
       )`,
    );
    const r = rows[0] ?? [];
    const visits = num(r[0]);
    return {
      visits,
      bounceRate: visits > 0 ? num(r[1]) / visits : 0,
      averageSeconds: Math.round(num(r[2])),
      pagesPerVisit: Math.round(num(r[3]) * 10) / 10,
      typicalScrollPercent: Math.round(num(r[4])),
      typicalSecondsToFirstInteraction:
        Math.round((num(r[5]) / 1000) * 10) / 10,
    };
  })();
}

// ---------------------------------------------------------- cookie choices

export interface CookieChoices {
  /** Visits where Okay was tapped on the cookie bar. */
  accepted: number;
  /** Visits where Decline was tapped. */
  declined: number;
}

/** Taps on the cookie bar's buttons, counted once per visit (last tap wins). */
export function getCookieChoices(
  opts: AnalyticsQueryOptions,
): Promise<CookieChoices> {
  const s = scopeFor(opts);
  return (async () => {
    const rows = await s.run(
      `SELECT choice, count() FROM (SELECT properties.visit_id AS sid, argMax(properties.choice, timestamp) AS choice FROM events WHERE event = 'cookie_choice' AND ${s.where} GROUP BY sid) GROUP BY choice`,
    );
    const out: CookieChoices = { accepted: 0, declined: 0 };
    for (const r of rows) {
      if (r[0] === "accepted") out.accepted = num(r[1]);
      else if (r[0] === "declined") out.declined = num(r[1]);
    }
    return out;
  })();
}

// ------------------------------------------------------------- page speed

export interface PageReadySummary {
  /** Typical (median) ms from opening a page until it answers taps, phones only. 0 when unknown. */
  phoneMedianMs: number;
  /** The slowest tenth of phone page loads take at least this long. */
  phoneSlowMs: number;
  /** Same median inside Instagram's or Facebook's own browser. */
  inAppMedianMs: number;
  phoneLoads: number;
}

export function getPageReady(
  opts: AnalyticsQueryOptions,
): Promise<PageReadySummary> {
  const s = scopeFor(opts);
  return (async () => {
    const rows = await s.run(
      `SELECT quantile(0.5)(ms), quantile(0.9)(ms), quantileIf(0.5)(ms, in_app IN ('instagram', 'facebook')), count() FROM (SELECT toFloat(properties.ms) AS ms, properties.in_app AS in_app FROM events WHERE event = 'page_ready' AND properties.$device_type = 'Mobile' AND ${s.where})`,
    );
    const r = rows[0] ?? [];
    const loads = num(r[3]);
    return {
      phoneMedianMs: loads ? Math.round(num(r[0])) : 0,
      phoneSlowMs: loads ? Math.round(num(r[1])) : 0,
      inAppMedianMs: Math.round(num(r[2])),
      phoneLoads: loads,
    };
  })();
}

// -------------------------------------------------------------- top pages

export interface TopPageRow {
  path: string;
  views: number;
  visitors: number;
  /** Share of visits to this page that scrolled at least halfway, 0 to 1. */
  reachedHalfway: number;
}

export function getTopPages(
  opts: AnalyticsQueryOptions,
): Promise<TopPageRow[]> {
  const s = scopeFor(opts);
  return (async () => {
    const rows = await s.run(
      `SELECT properties.$pathname AS path,
              countIf(event = '$pageview') AS views,
              uniqIf(distinct_id, event = '$pageview') AS visitors,
              uniqIf(properties.visit_id, event = 'scroll_depth' AND toFloat(properties.depth) = 50) AS halfway,
              uniqIf(properties.visit_id, event = '$pageview') AS sessions
       FROM events
       WHERE event IN ('$pageview', 'scroll_depth') AND ${s.where}
       GROUP BY path ORDER BY views DESC LIMIT 10`,
    );
    return rows
      .filter((r) => str(r[0]))
      .map((r) => ({
        path: String(r[0]),
        views: num(r[1]),
        visitors: num(r[2]),
        reachedHalfway: num(r[4]) > 0 ? Math.min(num(r[3]) / num(r[4]), 1) : 0,
      }));
  })();
}

// ------------------------------------------------------------------ forms

export interface FormFunnelStep {
  label: string;
  people: number;
}

export interface FormFunnel {
  name: string;
  started: number;
  submitted: number;
  /** Steps in the order people go through them: started, each field, tried to send, sent. */
  steps: FormFunnelStep[];
  /** Where people who gave up last were, most common first. */
  leftAt: { field: string; people: number }[];
}

export function getFormFunnels(
  opts: AnalyticsQueryOptions,
): Promise<FormFunnel[]> {
  const s = scopeFor(opts);
  return (async () => {
    const rows = await s.run(
      `SELECT properties.form_name AS form,
              event,
              if(event = 'form_abandoned', properties.last_field, properties.field) AS field,
              min(toFloat(properties.field_index)) AS idx,
              uniq(properties.visit_id) AS people
       FROM events
       WHERE event IN ('form_started', 'field_completed', 'submit_attempt', 'submit_success', 'form_abandoned')
         AND properties.form_name != '' AND ${s.where}
         AND (event != 'form_abandoned' OR properties.visit_id NOT IN (
           SELECT properties.visit_id FROM events
           WHERE event = 'submit_success' AND ${s.where}))
       GROUP BY form, event, field`,
    );

    const byForm = new Map<
      string,
      {
        started: number;
        attempted: number;
        submitted: number;
        fields: { field: string; idx: number; people: number }[];
        left: { field: string; people: number }[];
      }
    >();
    for (const r of rows) {
      const form = str(r[0]);
      if (!form) continue;
      const f = byForm.get(form) ?? {
        started: 0,
        attempted: 0,
        submitted: 0,
        fields: [],
        left: [],
      };
      const event = String(r[1]);
      const field = str(r[2]);
      const people = num(r[4]);
      if (event === "form_started") f.started += people;
      else if (event === "submit_attempt") f.attempted += people;
      else if (event === "submit_success") f.submitted += people;
      else if (event === "field_completed" && field)
        f.fields.push({ field, idx: num(r[3]), people });
      else if (event === "form_abandoned" && field)
        f.left.push({ field, people });
      byForm.set(form, f);
    }

    // Field names as the storefront tracks them, said the way staff would.
    const fieldLabel = (field: string) => FORM_FIELD_LABELS[field] ?? field;
    return [...byForm.entries()].map(([name, f]) => ({
      name,
      started: f.started,
      submitted: f.submitted,
      steps: [
        { label: "Started the form", people: f.started },
        ...f.fields
          .sort((a, b) => a.idx - b.idx)
          .map((x) => ({
            label: `Filled in ${fieldLabel(x.field)}`,
            people: x.people,
          })),
        { label: "Pressed the button", people: f.attempted },
        { label: FORM_DONE_LABELS[name] ?? "Finished", people: f.submitted },
      ],
      leftAt: f.left
        .sort((a, b) => b.people - a.people)
        .map((l) => ({ ...l, field: fieldLabel(l.field) })),
    }));
  })();
}

const FORM_FIELD_LABELS: Record<string, string> = {
  name: "name",
  fullName: "name",
  email: "email",
  phone: "phone number",
  message: "message",
  productId: "product",
  orderNumber: "order number",
  issue: "what went wrong",
};

/** The last step of each form, in its own words. */
const FORM_DONE_LABELS: Record<string, string> = {
  waitlist: "Joined",
  contact: "Message sent",
  warranty: "Claim sent",
};

// -------------------------------------------------------------- locations

export interface LocationRow {
  place: string;
  people: number;
}

export interface LocationSummary {
  /** Top places visitors browsed from, approximate (from their network). */
  visitors: LocationRow[];
  /** Top places people signed up from, approximate. Empty when a page filter is on. */
  signups: LocationRow[];
  /** True when signups are left out because a page filter is on. */
  signupsHidden: boolean;
}

export function getLocations(
  opts: AnalyticsQueryOptions,
): Promise<LocationSummary> {
  const s = scopeFor(opts);
  return (async () => {
    const { from, to } = rangeWindow(opts);
    const signupsHidden = (opts.page ?? { kind: "all" }).kind !== "all";
    const [visitorRows, signupGroups] = await Promise.all([
      s.run(
        `SELECT properties.$geoip_city_name AS city, properties.$geoip_country_name AS country,
                uniq(distinct_id) AS people
         FROM events WHERE event = '$pageview' AND ${s.where}
         GROUP BY city, country ORDER BY people DESC LIMIT 10`,
      ),
      signupsHidden
        ? Promise.resolve([])
        : prisma.waitlistEntry.groupBy({
            by: ["city", "country"],
            where: { submittedAt: { gte: from, lt: to } },
            _count: { _all: true },
            orderBy: { _count: { id: "desc" } },
            take: 10,
          }),
    ]);
    const place = (city: string | null, country: string | null) =>
      [city, country].filter(Boolean).join(", ") || "Unknown";
    return {
      visitors: visitorRows.map((r) => ({
        place: place(str(r[0]), str(r[1])),
        people: num(r[2]),
      })),
      signups: signupGroups.map((g) => ({
        place: place(g.city, g.country),
        people: g._count._all,
      })),
      signupsHidden,
    };
  })();
}

// ------------------------------------------------------------- blog posts

export interface BlogPostRow {
  path: string;
  views: number;
  visitors: number;
  /** Share of visits that scrolled at least three quarters down, 0 to 1. */
  readMost: number;
}

export interface BlogReport {
  posts: BlogPostRow[];
  /** Card clicks by where the card was shown, e.g. "home", "waitlist". */
  clicksBySource: { source: string; clicks: number }[];
}

/** Views per blog post and how people reached the posts. Always covers every
 * page, so the page filter on the dashboard does not apply here. */
export function getBlogReport(
  opts: AnalyticsQueryOptions,
): Promise<BlogReport> {
  const s = scopeFor({ ...opts, page: { kind: "all" } });
  return (async () => {
    const [posts, clicks] = await Promise.all([
      s.run(
        `SELECT properties.$pathname AS path,
                countIf(event = '$pageview') AS views,
                uniqIf(distinct_id, event = '$pageview') AS visitors,
                uniqIf(properties.visit_id, event = 'scroll_depth' AND toFloat(properties.depth) = 75) AS read_most,
                uniqIf(properties.visit_id, event = '$pageview') AS sessions
         FROM events
         WHERE event IN ('$pageview', 'scroll_depth') AND properties.$pathname LIKE '/journal/%' AND ${s.where}
         GROUP BY path ORDER BY views DESC LIMIT 10`,
      ),
      s.run(
        `SELECT properties.source AS source, count() AS clicks
         FROM events WHERE event = 'blog_card_clicked' AND ${s.where}
         GROUP BY source ORDER BY clicks DESC`,
      ),
    ]);
    return {
      posts: posts
        .filter((r) => str(r[0]))
        .map((r) => ({
          path: String(r[0]),
          views: num(r[1]),
          visitors: num(r[2]),
          readMost: num(r[4]) > 0 ? Math.min(num(r[3]) / num(r[4]), 1) : 0,
        })),
      clicksBySource: clicks
        .filter((r) => str(r[0]))
        .map((r) => ({ source: String(r[0]), clicks: num(r[1]) })),
    };
  })();
}

// ------------------------------------------------------------ shop funnel

// Owner, 2026-12-11: journey tracking for paid ads. Each step counts visits
// that did it at least once in the period (a visit is one stay on the site).

export const FUNNEL_STEPS = [
  { label: "Visited", events: ["$pageview"] },
  { label: "Viewed a product", events: ["product_viewed"] },
  { label: "Added to bag", events: ["add_to_cart", "preorder_clicked"] },
  { label: "Started checkout", events: ["checkout_started"] },
  { label: "Placed the order", events: ["order_placed"] },
  { label: "Opened payment", events: ["payment_opened"] },
  { label: "Paid", events: ["purchase_completed"] },
] as const;

export type FunnelSplit = "none" | "device" | "source";

export interface FunnelGroup {
  /** "All visits", a device ("Mobile") or a source ("instagram"). */
  group: string;
  steps: { label: string; visits: number }[];
}

const SOURCE_EXPR =
  "coalesce(nullIf(properties.ft_utm_source, ''), nullIf(properties.ft_referrer_host, ''), 'Direct')";

/**
 * Visits whose every "paid" event repeats an order first paid in another
 * visit (the thank-you page opened again elsewhere): not a sale of their own.
 * Events from before order numbers were sent (2026-12-21) are left as they are.
 */
function repeatPurchaseVisits(cells: readonly unknown[]): Set<string> {
  const paid = cells
    .flatMap((cell) => (Array.isArray(cell) ? (cell as unknown[]) : []))
    .filter((x): x is unknown[] => Array.isArray(x))
    .map(([order, visit, at]) => ({
      order: String(order),
      visit: String(visit),
      at: Number(at),
    }))
    .sort((a, b) => a.at - b.at);
  const firstVisit = new Map<string, string>();
  for (const p of paid)
    if (!firstVisit.has(p.order)) firstVisit.set(p.order, p.visit);
  const own = new Set(firstVisit.values());
  return new Set(paid.map((p) => p.visit).filter((v) => !own.has(v)));
}

export function getShopFunnel(
  opts: AnalyticsQueryOptions & { split?: FunnelSplit },
): Promise<FunnelGroup[]> {
  // The funnel always covers the whole site, whatever page filter is on.
  const s = scopeFor({ ...opts, page: { kind: "all" } });
  const split = opts.split ?? "none";
  const key =
    split === "device"
      ? "coalesce(properties.$device_type, 'Unknown')"
      : split === "source"
        ? SOURCE_EXPR
        : "'All visits'";
  const events = FUNNEL_STEPS.flatMap((step) => [...step.events]);
  return (async () => {
    // One row per event, group and visit, so a visit that did two "added to
    // bag" events still counts once for that step.
    const rows = await s.run(
      `SELECT event, ${key} AS k, groupUniqArray(properties.visit_id) AS visits, groupArrayIf(tuple(toString(properties.order_number), toString(properties.visit_id), toUnixTimestamp(timestamp)), event = 'purchase_completed' AND properties.order_number IS NOT NULL) AS orders FROM events WHERE event IN (${events.map((e) => `'${e}'`).join(", ")}) AND ${s.where} AND properties.visit_id IS NOT NULL GROUP BY event, k`,
    );
    const repeats = repeatPurchaseVisits(rows.map((r) => r[3]));
    const groups = new Map<string, Map<string, Set<string>>>();
    for (const r of rows) {
      const group = str(r[1]) ?? "Unknown";
      const visits = Array.isArray(r[2]) ? (r[2] as unknown[]).map(String) : [];
      const byStep = groups.get(group) ?? new Map<string, Set<string>>();
      const step = FUNNEL_STEPS.find((x) =>
        (x.events as readonly string[]).includes(String(r[0])),
      );
      if (!step) continue;
      const set = byStep.get(step.label) ?? new Set<string>();
      for (const v of visits) {
        if (step.label === "Paid" && repeats.has(v)) continue;
        set.add(v);
      }
      byStep.set(step.label, set);
      groups.set(group, byStep);
    }
    return [...groups.entries()]
      .map(([group, byStep]) => ({
        group,
        steps: FUNNEL_STEPS.map((step) => ({
          label: step.label,
          visits: byStep.get(step.label)?.size ?? 0,
        })),
      }))
      .sort((a, b) => b.steps[0]!.visits - a.steps[0]!.visits)
      .slice(0, 8);
  })();
}

// --------------------------------------------------------------- journeys

export interface JourneyReport {
  /** The most common paths through the site (first 5 pages, repeats merged). */
  paths: { path: string; visits: number }[];
  /** Paths of visits that added something to the bag. */
  shopperPaths: { path: string; visits: number }[];
  /** The last page of each visit. */
  exits: { page: string; visits: number }[];
}

// Page type, or the first part of the address for pages without one
// (checkout, account, insider).
const PAGE_KIND =
  "if(properties.page_type = 'other' OR properties.page_type IS NULL, coalesce(nullIf(extract(properties.$pathname, '^/([^/?#]+)'), ''), 'home'), properties.page_type)";

function pathsQuery(where: string, extra = ""): string {
  return `SELECT path, count() AS n FROM (SELECT properties.visit_id AS v, arrayStringConcat(arraySlice(arrayCompact(arrayMap(x -> x.2, arraySort(x -> x.1, groupArray(tuple(timestamp, ${PAGE_KIND}))))), 1, 5), ' > ') AS path FROM events WHERE event = '$pageview' AND ${where} AND properties.visit_id IS NOT NULL ${extra} GROUP BY v) GROUP BY path ORDER BY n DESC LIMIT 12`;
}

export function getJourneys(
  opts: AnalyticsQueryOptions,
): Promise<JourneyReport> {
  const s = scopeFor({ ...opts, page: { kind: "all" } });
  return (async () => {
    const [paths, shopperPaths, exits] = await Promise.all([
      s.run(pathsQuery(s.where)),
      s.run(
        pathsQuery(
          s.where,
          `AND properties.visit_id IN (SELECT properties.visit_id FROM events WHERE event IN ('add_to_cart', 'preorder_clicked') AND ${s.where})`,
        ),
      ),
      s.run(
        `SELECT last, count() AS n FROM (SELECT properties.visit_id AS v, argMax(properties.$pathname, timestamp) AS last FROM events WHERE event = '$pageview' AND ${s.where} AND properties.visit_id IS NOT NULL GROUP BY v) GROUP BY last ORDER BY n DESC LIMIT 10`,
      ),
    ]);
    const toPaths = (rows: HogqlRow[]) =>
      rows
        .map((r) => ({ path: str(r[0]) ?? "", visits: num(r[1]) }))
        .filter((r) => r.path);
    return {
      paths: toPaths(paths),
      shopperPaths: toPaths(shopperPaths),
      exits: exits
        .map((r) => ({ page: str(r[0]) ?? "", visits: num(r[1]) }))
        .filter((r) => r.page),
    };
  })();
}

// ----------------------------------------------------- product interest

export interface ProductInterestRow {
  slug: string;
  views: number;
  bagAdds: number;
}

/** Visits that viewed each product, and visits that added it to the bag. */
export function getProductInterest(
  opts: AnalyticsQueryOptions,
): Promise<ProductInterestRow[]> {
  const s = scopeFor({ ...opts, page: { kind: "all" } });
  return (async () => {
    const rows = await s.run(
      `SELECT properties.product_slug AS slug, uniqIf(properties.visit_id, event = 'product_viewed') AS views, uniqIf(properties.visit_id, event IN ('add_to_cart', 'preorder_clicked')) AS adds FROM events WHERE event IN ('product_viewed', 'add_to_cart', 'preorder_clicked') AND ${s.where} AND properties.product_slug IS NOT NULL GROUP BY slug ORDER BY views DESC LIMIT 30`,
    );
    return rows
      .map((r) => ({
        slug: str(r[0]) ?? "",
        views: num(r[1]),
        bagAdds: num(r[2]),
      }))
      .filter((r) => r.slug);
  })();
}

/** Visits per first-touch source, for sales by source. */
export function getVisitsBySource(
  opts: AnalyticsQueryOptions,
): Promise<{ source: string; visits: number }[]> {
  const s = scopeFor({ ...opts, page: { kind: "all" } });
  return (async () => {
    const rows = await s.run(
      `SELECT ${SOURCE_EXPR} AS src, uniq(properties.visit_id) AS n FROM events WHERE event = '$pageview' AND ${s.where} GROUP BY src ORDER BY n DESC LIMIT 50`,
    );
    return rows.map((r) => ({
      source: str(r[0]) ?? "Direct",
      visits: num(r[1]),
    }));
  })();
}
