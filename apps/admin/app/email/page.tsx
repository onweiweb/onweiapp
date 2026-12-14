import Link from "next/link";
import {
  EMAIL_KIND_LABELS,
  filterOneOf,
  filterText,
  formatIstDate,
  getEmailCampaign,
  listEmailCampaigns,
} from "@onwei/core";
import { hasPermission } from "@onwei/auth";
import {
  AdminBadge,
  AdminCard,
  AdminFilterBar,
  AdminPager,
  AdminTabLinks,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
  EmptyState,
  FilterSearch,
  FilterSelect,
  PageHeader,
} from "../_components/ui";
import { getCurrentStaff } from "../_lib/session";
import { requirePageSession } from "../_lib/requirePageSession";
import { pageWindow, parsePage, trimPage } from "../_lib/pagination";
import { EmailSender } from "./_send";
import { RetryFailed } from "./_retry";

// Email (owner, 2026-12-14): send an email designed elsewhere (uploaded
// HTML) to Insiders, customers and newsletter subscribers, and see what was
// sent. Rules for who may get what live in core email/contacts.ts.
const TABS = [
  { id: "send", label: "New email" },
  { id: "sent", label: "Sent emails" },
] as const;

type Params = Record<string, string | undefined>;

export default async function EmailPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const { permissions } = await requirePageSession("newsletter:view");
  const canManage = hasPermission(permissions, "newsletter:manage");
  const params = await searchParams;
  const tab = params.tab === "sent" || params.campaign ? "sent" : "send";

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Email"
        description="Send an email designed elsewhere to Insiders, customers and newsletter subscribers. Upload its HTML and images, pick people, send yourself a test, then send."
      />
      <AdminTabLinks basePath="/email" tabs={TABS} active={tab} />
      {tab === "send" ? (
        canManage ? (
          <EmailSender
            canManage={canManage}
            staffEmail={(await getCurrentStaff())?.email ?? ""}
          />
        ) : (
          <EmptyState
            title="You can see sent emails, but not send them"
            description="Ask someone who can manage the newsletter to give you access."
          />
        )
      ) : params.campaign ? (
        <CampaignDetail id={params.campaign} canManage={canManage} />
      ) : (
        <SentList params={params} />
      )}
    </main>
  );
}

const KIND_OPTIONS = (["MARKETING", "SERVICE"] as const).map((value) => ({
  value,
  label: EMAIL_KIND_LABELS[value].label,
}));

function Counts({
  sent,
  failed,
  sending,
}: {
  sent: number;
  failed: number;
  sending: number;
}) {
  return (
    <span className="flex flex-wrap gap-1">
      <AdminBadge tone="success">{sent} sent</AdminBadge>
      {failed ? <AdminBadge tone="problem">{failed} failed</AdminBadge> : null}
      {sending ? (
        <AdminBadge tone="pending">{sending} not finished</AdminBadge>
      ) : null}
    </span>
  );
}

async function SentList({ params }: { params: Params }) {
  const page = parsePage(params.page);
  const search = filterText(params.q);
  const kind = filterOneOf(params.kind, ["MARKETING", "SERVICE"]);
  const active = Boolean(search || kind);
  const { rows, hasNext } = trimPage(
    await listEmailCampaigns(pageWindow(page), { search, kind }),
  );
  const bar = (
    <AdminFilterBar pathname="/email" keep={{ tab: "sent" }} active={active}>
      <FilterSearch label="Subject" defaultValue={search} />
      <FilterSelect
        label="Kind"
        name="kind"
        allLabel="Any kind"
        defaultValue={kind}
        options={KIND_OPTIONS}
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
        title="No emails sent yet"
        description="Emails you send from New email show here, with how many went out."
      />
    );
  }
  return (
    <>
      {bar}
      <AdminTable>
        <AdminTableHead>
          <AdminTableHeaderCell>Subject</AdminTableHeaderCell>
          <AdminTableHeaderCell>Kind</AdminTableHeaderCell>
          <AdminTableHeaderCell>Who</AdminTableHeaderCell>
          <AdminTableHeaderCell>Result</AdminTableHeaderCell>
          <AdminTableHeaderCell>Sent</AdminTableHeaderCell>
        </AdminTableHead>
        <tbody>
          {rows.map((r) => (
            <AdminTableRow key={r.id}>
              <AdminTableCell>
                <Link
                  href={`/email?tab=sent&campaign=${r.id}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {r.subject}
                </Link>
              </AdminTableCell>
              <AdminTableCell>{EMAIL_KIND_LABELS[r.kind].label}</AdminTableCell>
              <AdminTableCell>
                <span className="block">{r.audienceLabel}</span>
                <span className="text-xs text-onwei-blue/60">
                  {r.plannedCount} planned
                </span>
              </AdminTableCell>
              <AdminTableCell>
                <Counts {...r} />
              </AdminTableCell>
              <AdminTableCell>
                <span className="block">{formatIstDate(r.createdAt)}</span>
                {r.sentBy ? (
                  <span className="text-xs text-onwei-blue/60">
                    by {r.sentBy}
                  </span>
                ) : null}
              </AdminTableCell>
            </AdminTableRow>
          ))}
        </tbody>
      </AdminTable>
      <AdminPager
        pathname="/email"
        page={page}
        hasNext={hasNext}
        params={{ tab: "sent", q: search, kind }}
      />
    </>
  );
}

async function CampaignDetail({
  id,
  canManage,
}: {
  id: string;
  canManage: boolean;
}) {
  const campaign = await getEmailCampaign(id);
  if (!campaign) {
    return (
      <EmptyState
        title="This email isn't there any more"
        description="Go back to Sent emails and pick another one."
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/email?tab=sent"
        className="w-fit text-xs uppercase tracking-wide text-onwei-blue/60 hover:text-onwei-blue"
      >
        &larr; Sent emails
      </Link>
      <AdminCard>
        <dl className="grid gap-4 text-sm text-onwei-blue sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <dt className="text-xs text-onwei-blue/60">Subject</dt>
            <dd className="font-medium">{campaign.subject}</dd>
            {campaign.preheader ? (
              <dd className="text-xs text-onwei-blue/70">
                {campaign.preheader}
              </dd>
            ) : null}
          </div>
          <div>
            <dt className="text-xs text-onwei-blue/60">Kind</dt>
            <dd>{EMAIL_KIND_LABELS[campaign.kind].label}</dd>
          </div>
          <div>
            <dt className="text-xs text-onwei-blue/60">Sent</dt>
            <dd>
              {formatIstDate(campaign.createdAt)}
              {campaign.sentBy ? ` by ${campaign.sentBy}` : ""}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-onwei-blue/60">Who</dt>
            <dd>
              {campaign.audienceLabel} ({campaign.plannedCount} planned)
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-onwei-blue/60">Result</dt>
            <dd>
              <Counts {...campaign} />
            </dd>
          </div>
        </dl>
        {canManage && campaign.failed > 0 ? (
          <div className="mt-4 border-t border-onwei-beige pt-4">
            <RetryFailed campaignId={campaign.id} failed={campaign.failed} />
          </div>
        ) : null}
        {campaign.sending > 0 ? (
          <p className="mt-3 text-xs text-onwei-blue/70">
            &ldquo;Not finished&rdquo; means the page was closed or the
            connection dropped while those were sending. They may or may not
            have gone out, so they aren&apos;t sent again automatically.
          </p>
        ) : null}
      </AdminCard>
      <div className="overflow-hidden rounded-2xl border border-onwei-beige bg-[#f3f3f3]">
        <iframe
          title="The email as sent"
          sandbox=""
          srcDoc={campaign.html}
          className="h-[75vh] w-full bg-white"
        />
      </div>
      <p className="text-xs text-onwei-blue/60">
        Shown with the blanks ({"{{first_name}}"} and so on) as they were
        written. Each person got their own values.
      </p>
    </div>
  );
}
