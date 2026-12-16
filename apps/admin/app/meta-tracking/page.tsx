import { hasPermission } from "@onwei/auth";
import {
  buildMetaCatalog,
  getMetaSettings,
  getMetaTrackingReport,
  META_LOG_KEEP_DAYS,
  type MetaEventCounts,
} from "@onwei/core";
import {
  AdminCard,
  AdminStat,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  CopyText,
  EmptyState,
  PageHeader,
} from "../_components/ui";
import { requirePageSession } from "../_lib/requirePageSession";
import { MetaSettingsForm } from "./_settingsForm";

// Meta tracking (owner, 2026-12-16): what our server sent Meta for ads, what
// failed, the test mode and domain codes, and the product catalog link.

export const dynamic = "force-dynamic";

const EVENT_LABELS: Record<string, string> = {
  ViewContent: "Viewed a product",
  Search: "Searched",
  AddToCart: "Added to cart",
  InitiateCheckout: "Started checkout",
  AddPaymentInfo: "Chose payment",
  Purchase: "Bought",
  Lead: "Signed up (waitlist, Insiders, newsletter)",
  CompleteRegistration: "Made an account",
  Contact: "Sent the contact form",
  OrderDelivered: "Order delivered",
  OrderCancelled: "Order cancelled",
};
const ORDER = Object.keys(EVENT_LABELS);

const when = (date: Date) =>
  date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

function siteUrl(): string {
  return (
    process.env.WEB_APP_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "https://www.onwei.in"
  ).replace(/\/$/, "");
}

function CountsTable({
  today,
  week,
}: {
  today: MetaEventCounts[];
  week: MetaEventCounts[];
}) {
  const find = (rows: MetaEventCounts[], name: string) =>
    rows.find((r) => r.eventName === name);
  const names = ORDER.filter((n) => find(week, n));
  if (names.length === 0)
    return (
      <EmptyState
        title="Nothing sent yet"
        description="Numbers show here as soon as shoppers browse the site."
      />
    );
  return (
    <AdminTable>
      <AdminTableHead>
        <AdminTableHeaderCell>What the shopper did</AdminTableHeaderCell>
        <AdminTableHeaderCell>Sent today</AdminTableHeaderCell>
        <AdminTableHeaderCell>Sent, last 7 days</AdminTableHeaderCell>
        <AdminTableHeaderCell>Waiting to resend</AdminTableHeaderCell>
        <AdminTableHeaderCell>Refused by Meta</AdminTableHeaderCell>
      </AdminTableHead>
      <tbody>
        {names.map((name) => {
          const w = find(week, name)!;
          return (
            <AdminTableRow key={name}>
              <AdminTableCell>{EVENT_LABELS[name] ?? name}</AdminTableCell>
              <AdminTableCell>{find(today, name)?.sent ?? 0}</AdminTableCell>
              <AdminTableCell>{w.sent}</AdminTableCell>
              <AdminTableCell>{w.retrying || "-"}</AdminTableCell>
              <AdminTableCell
                className={w.failed ? "font-semibold text-onwei-black" : ""}
              >
                {w.failed || "-"}
              </AdminTableCell>
            </AdminTableRow>
          );
        })}
      </tbody>
    </AdminTable>
  );
}

export default async function MetaTrackingPage() {
  const staff = await requirePageSession("waitlist:view");
  const url = siteUrl();
  const [report, settings, catalog] = await Promise.all([
    getMetaTrackingReport(),
    getMetaSettings(),
    buildMetaCatalog(url).catch(() => null),
  ]);
  const weekSent = report.week.reduce((n, r) => n + r.sent, 0);
  const weekFailed = report.week.reduce((n, r) => n + r.failed, 0);
  const feedUrl = `${url}/feeds/meta-catalog.csv`;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Meta ads tracking"
        description="What our server tells Meta (Facebook and Instagram ads) about shoppers' steps, so ads can be measured. The shopper's browser sends the same steps too, and Meta counts each once."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <AdminStat label="Sent, last 7 days" value={weekSent} />
        <AdminStat
          label="Refused by Meta"
          value={weekFailed}
          tone={weekFailed ? "alert" : "plain"}
          note={weekFailed ? "See the list below." : "All good."}
        />
        <AdminStat
          label="With email or phone"
          value={
            report.matchShare === null
              ? "-"
              : `${Math.round(report.matchShare * 100)}%`
          }
          note="More means Meta matches more sales to ads."
        />
        <AdminStat
          label="Last sent"
          value={report.lastSentAt ? when(report.lastSentAt) : "-"}
          note={
            report.testSends
              ? `${report.testSends} test sends this week (not counted).`
              : undefined
          }
        />
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Steps sent to Meta</h2>
        <CountsTable today={report.today} week={report.week} />
        <p className="text-xs text-onwei-blue/70">
          Sends that fail because Meta is down or busy are tried again every
          hour for up to six days. Records are kept {META_LOG_KEEP_DAYS} days.
          Shoppers who tapped Decline on the cookie bar are never sent.
        </p>
      </section>

      {report.problems.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Problems</h2>
          <AdminTable scroll>
            <AdminTableHead>
              <AdminTableHeaderCell>When</AdminTableHeaderCell>
              <AdminTableHeaderCell>Step</AdminTableHeaderCell>
              <AdminTableHeaderCell>What happens next</AdminTableHeaderCell>
              <AdminTableHeaderCell>Meta said</AdminTableHeaderCell>
            </AdminTableHead>
            <tbody>
              {report.problems.map((p, i) => (
                <AdminTableRow key={i}>
                  <AdminTableCell>{when(p.createdAt)}</AdminTableCell>
                  <AdminTableCell>
                    {EVENT_LABELS[p.eventName] ?? p.eventName}
                  </AdminTableCell>
                  <AdminTableCell>
                    {p.status === "RETRYING" && p.nextAttemptAt
                      ? `Tries again ${when(p.nextAttemptAt)}`
                      : `Gave up after ${p.attempts} ${p.attempts === 1 ? "try" : "tries"}`}
                  </AdminTableCell>
                  <AdminTableCell className="max-w-[28rem] whitespace-normal">
                    {p.error ?? "-"}
                  </AdminTableCell>
                </AdminTableRow>
              ))}
            </tbody>
          </AdminTable>
        </section>
      ) : null}

      <MetaSettingsForm
        canManage={hasPermission(staff.permissions, "settings:manage")}
        siteUrl={url}
        initial={{
          testEventCode: settings.testEventCode ?? "",
          domainVerification: settings.domainVerification ?? "",
        }}
      />

      <AdminCard>
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Product catalog for Meta</h2>
          <p className="text-sm text-onwei-blue/80">
            In Meta Commerce Manager, add a data source, choose Data feed,
            Scheduled feed, paste this link and pick Hourly. Prices follow the
            shop (launch and lap prices show as the sale price) and stock
            follows Inventory.
          </p>
          <CopyText text={feedUrl} label="catalog link" />
          {catalog ? (
            <p className="text-sm">
              {catalog.rows.length}{" "}
              {catalog.rows.length === 1 ? "product" : "products"} in the
              catalog.
              {catalog.skipped.length
                ? ` Left out: ${catalog.skipped.map((s) => `${s.name} (${s.reason === "no photo" ? "no photo yet" : "no options"})`).join(", ")}.`
                : ""}
            </p>
          ) : (
            <p className="text-sm text-onwei-black">
              Couldn&apos;t build the catalog just now. Refresh to try again.
            </p>
          )}
        </div>
      </AdminCard>
    </main>
  );
}
