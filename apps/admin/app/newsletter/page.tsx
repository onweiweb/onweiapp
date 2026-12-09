import Link from "next/link";
import {
  filterDate,
  filterOneOf,
  filterText,
  istDateOf,
  istDayRange,
  listNewsletterIssues,
  formatIstDate,
} from "@onwei/core";
import { prisma, type Prisma } from "@onwei/database";
import { hasPermission } from "@onwei/auth";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import { AddNewsletterSubscriberForm } from "../_components/AddNewsletterSubscriberForm";
import {
  AdminBadge,
  AdminFilterBar,
  AdminPager,
  FilterCount,
  FilterDates,
  FilterSearch,
  FilterSelect,
  AdminTabLinks,
  EmptyState,
  LinkButton,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  PageHeader,
} from "../_components/ui";

export default async function NewsletterPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    tab?: string;
    q?: string;
    status?: string;
    source?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const { permissions } = await requirePageSession("newsletter:view");
  const canManage = hasPermission(permissions, "newsletter:manage");
  const params = await searchParams;
  const page = parsePage(params.page);
  const tab = params.tab === "subscribers" ? "subscribers" : "newsletters";

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Newsletter"
        description="Write and send newsletters to the people who signed up for emails. Every newsletter has an unsubscribe link."
        actions={
          canManage ? (
            <LinkButton href="/newsletter/new">Write a newsletter</LinkButton>
          ) : undefined
        }
      />
      <AdminTabLinks basePath="/newsletter" tabs={TABS} active={tab} />
      {tab === "newsletters" ? (
        <Newsletters page={page} params={params} />
      ) : (
        <Subscribers page={page} canManage={canManage} params={params} />
      )}
    </main>
  );
}

const TABS = [
  { id: "newsletters", label: "Newsletters" },
  { id: "subscribers", label: "Subscribers" },
] as const;

const STATUS = {
  DRAFT: { label: "Draft", tone: "pending" },
  SENDING: { label: "Sending", tone: "active" },
  SENT: { label: "Sent", tone: "success" },
} as const;

type Params = Record<string, string | undefined>;

async function Newsletters({ page, params }: { page: number; params: Params }) {
  const search = filterText(params.q);
  const status = filterOneOf(params.status, ["DRAFT", "SENDING", "SENT"]);
  const active = Boolean(search || status);
  const { rows, hasNext } = trimPage(
    await listNewsletterIssues(pageWindow(page), { search, status }),
  );
  const bar = (
    <AdminFilterBar
      pathname="/newsletter"
      keep={{ tab: "newsletters" }}
      active={active}
    >
      <FilterSearch label="Subject" defaultValue={search} />
      <FilterSelect
        label="Status"
        name="status"
        allLabel="Any status"
        defaultValue={status}
        options={Object.entries(STATUS).map(([value, info]) => ({
          value,
          label: info.label,
        }))}
      />
    </AdminFilterBar>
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
        title="No newsletters yet"
        description="Write one, send yourself a test, then send it to your subscribers."
      />
    );
  }
  return (
    <>
      {bar}
      <AdminTable>
        <AdminTableHead>
          <AdminTableHeaderCell>Subject</AdminTableHeaderCell>
          <AdminTableHeaderCell>Status</AdminTableHeaderCell>
          <AdminTableHeaderCell>Sent to</AdminTableHeaderCell>
          <AdminTableHeaderCell>Date</AdminTableHeaderCell>
        </AdminTableHead>
        <tbody>
          {rows.map((r) => (
            <AdminTableRow key={r.id}>
              <AdminTableCell>
                <Link
                  href={`/newsletter/${r.id}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {r.subject}
                </Link>
              </AdminTableCell>
              <AdminTableCell>
                <AdminBadge tone={STATUS[r.status].tone}>
                  {STATUS[r.status].label}
                </AdminBadge>
              </AdminTableCell>
              <AdminTableCell>
                {r.sent}
                {r.failed ? ` (${r.failed} failed)` : ""}
              </AdminTableCell>
              <AdminTableCell>
                {istDateOf(r.sentAt ?? r.createdAt)}
              </AdminTableCell>
            </AdminTableRow>
          ))}
        </tbody>
      </AdminTable>
      <AdminPager
        pathname="/newsletter"
        page={page}
        hasNext={hasNext}
        params={{ tab: "newsletters", q: search, status }}
      />
    </>
  );
}

async function Subscribers({
  page,
  canManage,
  params,
}: {
  page: number;
  canManage: boolean;
  params: Params;
}) {
  const search = filterText(params.q);
  const status = filterOneOf(params.status, ["on", "off"]);
  const from = filterDate(params.from);
  const to = filterDate(params.to);
  const joined = istDayRange(from, to);
  const sources = await prisma.newsletterSubscriber.groupBy({
    by: ["source"],
    where: { source: { not: null } },
    orderBy: { source: "asc" },
  });
  const source = filterOneOf(
    params.source,
    sources.flatMap((s) => (s.source ? [s.source] : [])),
  );
  const active = Boolean(search || status || source || joined);
  const where: Prisma.NewsletterSubscriberWhereInput = {
    ...(search ? { email: { contains: search, mode: "insensitive" } } : {}),
    ...(status === "on" ? { unsubscribedAt: null } : {}),
    ...(status === "off" ? { unsubscribedAt: { not: null } } : {}),
    ...(source ? { source } : {}),
    ...(joined ? { subscribedAt: joined } : {}),
  };
  const [fetched, total] = await Promise.all([
    prisma.newsletterSubscriber.findMany({
      where,
      orderBy: [{ subscribedAt: "desc" }, { id: "desc" }],
      ...pageWindow(page),
    }),
    active ? prisma.newsletterSubscriber.count({ where }) : Promise.resolve(0),
  ]);
  const { rows: subscribers, hasNext } = trimPage(fetched);

  return (
    <>
      {canManage ? <AddNewsletterSubscriberForm /> : null}

      <AdminFilterBar
        pathname="/newsletter"
        keep={{ tab: "subscribers" }}
        active={active}
      >
        <FilterSearch label="Email" defaultValue={search} />
        <FilterSelect
          label="Status"
          name="status"
          allLabel="Everyone"
          defaultValue={status}
          options={[
            { value: "on", label: "Subscribed" },
            { value: "off", label: "Unsubscribed" },
          ]}
        />
        <FilterSelect
          label="Signed up from"
          name="source"
          allLabel="Anywhere"
          defaultValue={source}
          options={sources.flatMap((s) =>
            s.source ? [{ value: s.source, label: s.source }] : [],
          )}
        />
        <FilterDates label="Signed up" from={from} to={to} />
      </AdminFilterBar>
      {active ? <FilterCount total={total} noun="subscribers" /> : null}

      {subscribers.length === 0 ? (
        <p className="text-onwei-blue/70">
          {active
            ? "No subscribers match these filters."
            : "No subscribers yet, they'll show up here once someone signs up."}
        </p>
      ) : (
        <AdminTable>
          <AdminTableHead>
            <AdminTableHeaderCell>Email</AdminTableHeaderCell>
            <AdminTableHeaderCell>Source</AdminTableHeaderCell>
            <AdminTableHeaderCell>Status</AdminTableHeaderCell>
            <AdminTableHeaderCell>Subscribed</AdminTableHeaderCell>
          </AdminTableHead>
          <tbody>
            {subscribers.map((subscriber) => (
              <AdminTableRow key={subscriber.id}>
                <AdminTableCell>{subscriber.email}</AdminTableCell>
                <AdminTableCell>{subscriber.source ?? "-"}</AdminTableCell>
                <AdminTableCell>
                  <AdminBadge
                    tone={subscriber.unsubscribedAt ? "problem" : "success"}
                  >
                    {subscriber.unsubscribedAt ? "Unsubscribed" : "Subscribed"}
                  </AdminBadge>
                </AdminTableCell>
                <AdminTableCell>
                  {formatIstDate(subscriber.subscribedAt)}
                </AdminTableCell>
              </AdminTableRow>
            ))}
          </tbody>
        </AdminTable>
      )}
      <AdminPager
        pathname="/newsletter"
        page={page}
        hasNext={hasNext}
        params={{ tab: "subscribers", q: search, status, source, from, to }}
      />
    </>
  );
}
