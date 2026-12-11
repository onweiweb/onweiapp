import Link from "next/link";
import {
  WHATSAPP_PURPOSES,
  WHATSAPP_PURPOSE_LIST,
  filterDate,
  listWhatsAppMessages,
  countWhatsAppOptOuts,
  getWhatsAppStats,
  listWhatsAppTemplates,
  missingGupshupSettings,
  templateFitFor,
  templateFitMessage,
  type WhatsAppTemplateView,
  whatsAppPurposeTitle,
} from "@onwei/core";
import { hasPermission } from "@onwei/auth";
import {
  AdminBadge,
  AdminCard,
  AdminInput,
  AdminPager,
  AdminFilterBar,
  FilterDates,
  FilterSelect,
  AdminTabLinks,
  EmptyState,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  PageHeader,
  type StatusTone,
} from "../_components/ui";
import { redirect } from "next/navigation";
import { requirePageSession } from "../_lib/requirePageSession";
import { PAGE_SIZE, parsePage } from "../_lib/pagination";
import { MESSAGE_WHEN as WHEN, after } from "../_lib/messageTiming";
import type { WhatsAppPurpose, WhatsAppStatus } from "@onwei/database";
import { WhatsAppRowActions, WhatsAppSwitch } from "./_components";
import { FailedBadge, WhatsAppFailure } from "../_components/WhatsAppFailure";
import { cachedGupshupTemplates } from "./_gupshup";
import { WhatsAppSender } from "./_send";
import { SentTab, WHATSAPP_RANGES, type WhatsAppRange } from "./_sent";

/**
 * Why the saved template can't be used now, by Gupshup's current list, or
 * null when it can (or when Gupshup couldn't be asked).
 */
function problemOf(
  template: WhatsAppTemplateView,
  list: Awaited<ReturnType<typeof cachedGupshupTemplates>>,
): string | null {
  if (!template.gupshupTemplateId || !list.ok) return null;
  const found = list.templates.find((t) => t.id === template.gupshupTemplateId);
  if (!found) return "This template isn't in Gupshup any more.";
  const fit = templateFitFor(template.purpose, found);
  if (fit === "OK") return null;
  const reason =
    fit === "NOT_APPROVED" && found.reason ? ` (${found.reason})` : "";
  return `${templateFitMessage(template.purpose, found, fit)}${reason}`;
}

/** The chosen template's own category in Gupshup, e.g. "utility". */
function mappedCategory(
  template: WhatsAppTemplateView,
  list: Awaited<ReturnType<typeof cachedGupshupTemplates>>,
): string | null {
  if (!template.gupshupTemplateId || !list.ok) return null;
  const found = list.templates.find((t) => t.id === template.gupshupTemplateId);
  return found ? found.category.toLowerCase() : null;
}

const STATS_DAYS = 7;

function statusOf(
  template: WhatsAppTemplateView,
  problem: string | null,
): { label: string; tone: StatusTone } {
  if (!template.gupshupTemplateId) {
    return { label: "Not set up", tone: "pending" };
  }
  if (problem) {
    return {
      label: template.isActive ? "On, template rejected" : "Template rejected",
      tone: "problem",
    };
  }
  if (template.headerType === "IMAGE" && !template.headerImageUrl) {
    return { label: "Needs an image", tone: "problem" };
  }
  return template.isActive
    ? { label: "On", tone: "success" }
    : { label: "Off", tone: "pending" };
}

// One WhatsApp section (owner, 2026-12-11): sends from admin to Insiders and
// customers, their log, the automatic messages and every message sent.
// Each tab shows to staff who can use it.
const TABS = [
  { id: "send", label: "New message", permission: "waitlist:view" },
  { id: "sent", label: "Sent messages", permission: "waitlist:view" },
  { id: "auto", label: "Automatic messages", permission: "settings:view" },
  { id: "log", label: "Every message", permission: "settings:view" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const STATUS_INFO: Record<WhatsAppStatus, { label: string; tone: StatusTone }> =
  {
    SENDING: { label: "Sending", tone: "pending" },
    SENT: { label: "Sent", tone: "active" },
    DELIVERED: { label: "Delivered", tone: "success" },
    READ: { label: "Read", tone: "success" },
    FAILED: { label: "Failed", tone: "problem" },
  };

type SearchParams = {
  tab?: string;
  campaign?: string;
  range?: string;
  page?: string;
  purpose?: string;
  status?: string;
  phone?: string;
  from?: string;
  to?: string;
};

const TAB_HELP: Record<TabId, string> = {
  send: "Send an approved WhatsApp template to Insiders and customers, one step at a time.",
  sent: "Each message sent from New message, and how far it got.",
  auto: "Messages Onwei sends on its own (sign-in codes, order updates, Insider welcome). For each one: choose an approved template, send yourself a test, then switch it on.",
  log: "Every WhatsApp message Onwei sent and how far it got. Numbers are partly hidden.",
};

export default async function WhatsAppPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const staff = await requirePageSession();
  const params = await searchParams;
  const tabs = TABS.filter((t) =>
    hasPermission(staff.permissions, t.permission),
  );
  if (tabs.length === 0) redirect("/");
  // "messages" was the automatic messages tab before the section moved.
  const asked = params.tab === "messages" ? "auto" : params.tab;
  const tab: TabId = tabs.find((t) => t.id === asked)?.id ?? tabs[0]!.id;
  return (
    <main className="flex flex-col gap-6">
      <PageHeader title="WhatsApp" description={TAB_HELP[tab]} />
      <AdminTabLinks basePath="/whatsapp" tabs={tabs} active={tab} />
      {tab === "send" ? (
        <WhatsAppSender
          canManage={hasPermission(staff.permissions, "waitlist:manage")}
        />
      ) : null}
      {tab === "sent" ? (
        <SentTab
          page={parsePage(params.page)}
          campaign={params.campaign?.slice(0, 64)}
          status={params.status}
          range={
            WHATSAPP_RANGES.includes(params.range as WhatsAppRange)
              ? (params.range as WhatsAppRange)
              : "30d"
          }
        />
      ) : null}
      {tab === "auto" ? <AutomaticTab staff={staff} /> : null}
      {tab === "log" ? <LogTab params={params} /> : null}
    </main>
  );
}

async function AutomaticTab({ staff }: { staff: { permissions: string[] } }) {
  const canManage = hasPermission(staff.permissions, "settings:manage");
  const [templates, stats, optOuts, gupshupList] = await Promise.all([
    listWhatsAppTemplates(),
    getWhatsAppStats(STATS_DAYS),
    countWhatsAppOptOuts(),
    cachedGupshupTemplates(),
  ]);
  const missing = missingGupshupSettings();
  const webhookReady = Boolean(process.env.GUPSHUP_WEBHOOK_TOKEN?.trim());

  return (
    <div className="flex flex-col gap-6">
      <AdminCard className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4 text-sm text-onwei-blue/80">
        {missing.length === 0 ? (
          <AdminBadge tone="success">Connected</AdminBadge>
        ) : (
          <AdminBadge tone="problem">Not connected</AdminBadge>
        )}
        {missing.length > 0 ? (
          <span>Missing settings: {missing.join(", ")}.</span>
        ) : null}
        {missing.length === 0 && !gupshupList.ok ? (
          <span>
            Couldn&apos;t check template approvals with Gupshup just now.
          </span>
        ) : null}
        <span>Delivery updates: {webhookReady ? "on" : "not set up"}</span>
        <span>
          {optOuts} {optOuts === 1 ? "number" : "numbers"} replied STOP (they
          only get sign-in codes)
        </span>
      </AdminCard>

      <AdminTable>
        <AdminTableHead>
          <AdminTableHeaderCell>Message</AdminTableHeaderCell>
          <AdminTableHeaderCell>Status</AdminTableHeaderCell>
          <AdminTableHeaderCell>Last {STATS_DAYS} days</AdminTableHeaderCell>
          <AdminTableHeaderCell>
            <span className="sr-only">Actions</span>
          </AdminTableHeaderCell>
        </AdminTableHead>
        <tbody>
          {WHATSAPP_PURPOSE_LIST.map((info) => {
            const template = templates.find((t) => t.purpose === info.purpose)!;
            const stat = stats.find((s) => s.purpose === info.purpose)!;
            const problem = problemOf(template, gupshupList);
            const status = statusOf(template, problem);
            const delivered = stat.byStatus.DELIVERED + stat.byStatus.READ;
            return (
              <AdminTableRow key={info.purpose}>
                <AdminTableCell>
                  <p className="font-medium">{info.title}</p>
                  {template.templateName ? (
                    <p className="text-xs text-onwei-blue/60">
                      {template.templateName}
                      {mappedCategory(template, gupshupList)
                        ? ` · ${mappedCategory(template, gupshupList)}`
                        : ""}
                    </p>
                  ) : null}
                </AdminTableCell>
                <AdminTableCell>
                  <AdminBadge tone={status.tone}>{status.label}</AdminBadge>
                  {problem ? (
                    <p className="mt-1 max-w-xs whitespace-normal text-xs text-onwei-blue/70">
                      {problem}
                    </p>
                  ) : null}
                  {canManage ? (
                    <WhatsAppSwitch
                      info={info}
                      template={template}
                      problem={problem}
                    />
                  ) : null}
                </AdminTableCell>
                <AdminTableCell>
                  <p>
                    {stat.total} sent · {delivered} delivered ·{" "}
                    {stat.byStatus.FAILED} failed
                    {stat.held ? ` · ${stat.held} held by Meta` : ""}
                  </p>
                  {stat.topFailures[0] ? (
                    <p className="max-w-md whitespace-normal text-xs text-onwei-blue/60">
                      Most common problem: {stat.topFailures[0].message}{" "}
                      <Link
                        href={`/whatsapp?tab=log&status=FAILED&purpose=${info.purpose}`}
                        className="underline"
                      >
                        See them in the log
                      </Link>
                    </p>
                  ) : null}
                </AdminTableCell>
                <AdminTableCell>
                  <WhatsAppRowActions
                    info={info}
                    template={template}
                    problem={problem}
                    canManage={canManage}
                  />
                </AdminTableCell>
              </AdminTableRow>
            );
          })}
        </tbody>
      </AdminTable>
    </div>
  );
}

async function LogTab({ params }: { params: SearchParams }) {
  const page = parsePage(params.page);
  const purpose =
    params.purpose &&
    (params.purpose in WHATSAPP_PURPOSES || params.purpose === "CAMPAIGN")
      ? (params.purpose as WhatsAppPurpose)
      : undefined;
  const status =
    params.status && params.status in STATUS_INFO
      ? (params.status as WhatsAppStatus)
      : undefined;
  const phone = (params.phone ?? "").replace(/\D/g, "").slice(-10);
  const from = filterDate(params.from);
  const to = filterDate(params.to);
  const active = Boolean(purpose || status || phone || from || to);
  const { rows, hasNext } = await listWhatsAppMessages({
    page,
    pageSize: PAGE_SIZE,
    purpose,
    status,
    phoneEnding: phone || undefined,
    from,
    to,
  });

  return (
    <div className="flex flex-col gap-4">
      <AdminCard className="flex flex-col gap-3 py-4">
        <AdminFilterBar
          pathname="/whatsapp"
          keep={{ tab: "log" }}
          active={active}
        >
          <FilterSelect
            label="Message"
            name="purpose"
            allLabel="All messages"
            defaultValue={purpose}
            options={[
              ...WHATSAPP_PURPOSE_LIST.map((info) => ({
                value: info.purpose,
                label: info.title,
              })),
              { value: "CAMPAIGN", label: "Sent from Insiders" },
            ]}
          />
          <FilterSelect
            label="Status"
            name="status"
            allLabel="Any status"
            defaultValue={status}
            options={Object.entries(STATUS_INFO).map(([key, info]) => ({
              value: key,
              label: info.label,
            }))}
          />
          <label className="flex flex-col gap-1.5 text-sm text-onwei-blue">
            Number ends with
            <AdminInput
              name="phone"
              defaultValue={phone}
              inputMode="numeric"
              placeholder="e.g. 3210"
              className="w-36"
            />
          </label>
          <FilterDates label="Sent" from={from} to={to} />
        </AdminFilterBar>
        <p className="text-xs text-onwei-blue/70">
          <strong>Sending</strong>: being handed to Gupshup.{" "}
          <strong>Sent</strong>: Gupshup accepted it. <strong>Delivered</strong>
          : it reached the phone. <strong>Read</strong>: they opened it.{" "}
          <strong>Failed</strong>: it didn&apos;t go out, with the reason in
          plain words. <strong>Held by Meta</strong>: Meta held a marketing
          message back (not our fault), it can be sent again later. Stuck on
          Sent for hours usually means the phone is off, or delivery updates
          aren&apos;t reaching us.
        </p>
      </AdminCard>

      {rows.length === 0 ? (
        <EmptyState
          title="No messages here"
          description={
            active
              ? "Nothing matches these filters."
              : "Once Onwei sends a WhatsApp, it shows up here."
          }
        />
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>When</AdminTableHeaderCell>
            <AdminTableHeaderCell>Message</AdminTableHeaderCell>
            <AdminTableHeaderCell>To</AdminTableHeaderCell>
            <AdminTableHeaderCell>Status</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {rows.map((row) => {
              const info = STATUS_INFO[row.status];
              const timing =
                row.status === "READ"
                  ? after(row.createdAt, row.readAt)
                  : row.status === "DELIVERED"
                    ? after(row.createdAt, row.deliveredAt)
                    : row.status === "FAILED"
                      ? after(row.createdAt, row.failedAt)
                      : null;
              return (
                <AdminTableRow key={row.id}>
                  <AdminTableCell className="whitespace-nowrap">
                    {WHEN.format(row.createdAt)}
                  </AdminTableCell>
                  <AdminTableCell>
                    {row.purpose === "CAMPAIGN"
                      ? `Insiders send: ${row.templateName ?? "template"}`
                      : whatsAppPurposeTitle(row.purpose)}
                  </AdminTableCell>
                  <AdminTableCell>
                    <p>{row.name ?? "Test send or not linked"}</p>
                    <p className="text-xs text-onwei-blue/60">{row.phone}</p>
                  </AdminTableCell>
                  <AdminTableCell className="max-w-sm">
                    {row.status === "FAILED" ? (
                      <FailedBadge code={row.failureCode} />
                    ) : (
                      <AdminBadge tone={info.tone}>{info.label}</AdminBadge>
                    )}
                    {timing ? (
                      <span className="ml-2 text-xs text-onwei-blue/60">
                        {timing}
                      </span>
                    ) : null}
                    {row.status === "FAILED" ? (
                      <WhatsAppFailure
                        code={row.failureCode}
                        reason={row.failureReason}
                      />
                    ) : null}
                  </AdminTableCell>
                </AdminTableRow>
              );
            })}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/whatsapp"
        page={page}
        hasNext={hasNext}
        params={{
          tab: "log",
          purpose,
          status,
          phone: phone || undefined,
          from,
          to,
        }}
      />
    </div>
  );
}
