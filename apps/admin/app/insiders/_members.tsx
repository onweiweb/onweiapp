import {
  describeSource,
  firstNameOf,
  insiderAddressUrl,
  insiderShareMessage,
  listWaitlistEntries,
  listWaitlistLinkSources,
  formatIstDate,
} from "@onwei/core";
import {
  hasMemberFilters,
  memberFilterQuery,
  memberFiltersFrom,
} from "./_memberFilters";
import { webUrl } from "../api/insiders/_lib/insiderMail";
import { CopyAddressLink } from "./_copyLinks";
import { MemberAnswers } from "./_memberAnswers";
import {
  AdminBadge,
  AdminButton,
  AdminFilterBar,
  AdminPager,
  FilterDates,
  FilterSearch,
  FilterSelect,
  AdminTable,
  AdminTableCell,
  AdminTableHead,
  AdminTableHeaderCell,
  AdminTableRow,
} from "../_components/ui";

/** Insiders > Members: everyone who has signed up (was the Waitlist page). */
export async function MembersTab({
  page,
  params,
}: {
  page: number;
  params: Record<string, string | undefined>;
}) {
  const filters = memberFiltersFrom(params);
  const active = hasMemberFilters(filters);
  const query = memberFilterQuery(filters);
  const [{ entries, hasNext, firstSerial, total }, linkSources] =
    await Promise.all([
      listWaitlistEntries({ page, ...filters }),
      listWaitlistLinkSources(),
    ]);
  const secret = process.env.INSIDER_LINK_SECRET;
  const site = webUrl();

  /** The member's private address link, or null when it can't be made. */
  function addressUrlFor(id: string): string | null {
    try {
      return insiderAddressUrl(id, site, secret);
    } catch {
      return null;
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-sm text-onwei-blue/70">
        To send someone their address form yourself (for example on WhatsApp),
        use Copy link or Copy message in their row. Each copied link works for
        90 days and opens only that person&apos;s form. Whichever link they use,
        from the email, WhatsApp or one you sent, they see the same saved
        address and can change it until the card is posted.
      </p>
      <AdminFilterBar
        pathname="/insiders"
        keep={{ tab: "members" }}
        active={active}
        actions={
          <a href={`/api/waitlist/export${query ? `?${query}` : ""}`}>
            <AdminButton type="button" variant="secondary">
              {active ? "Export these as CSV" : "Export as CSV"}
            </AdminButton>
          </a>
        }
      >
        <FilterSearch
          label="Name, email, phone, Insider code or city"
          defaultValue={filters.search}
          placeholder="e.g. priya@example.com"
        />
        <FilterSelect
          label="Fitness level"
          name="fitness"
          allLabel="Any level"
          defaultValue={filters.fitness}
          options={[
            { value: "low", label: "Fridge runs (0 to 33)" },
            { value: "mid", label: "Daily walks (34 to 66)" },
            { value: "high", label: "Beating my PBs (67 to 100)" },
            { value: "none", label: "Not answered" },
          ]}
        />
        <FilterSelect
          label="Link source"
          name="source"
          allLabel="Any source"
          defaultValue={filters.linkSource}
          options={[
            { value: "direct", label: "No tracked link" },
            ...linkSources.map((s) => ({ value: s, label: s })),
          ]}
        />
        <FilterSelect
          label="Card address"
          name="address"
          allLabel="With or without"
          defaultValue={filters.address}
          options={[
            { value: "yes", label: "Address shared" },
            { value: "no", label: "No address yet" },
          ]}
        />
        <FilterSelect
          label="Emails"
          name="emails"
          allLabel="Everyone"
          defaultValue={filters.emails}
          options={[
            { value: "on", label: "Still getting emails" },
            { value: "off", label: "Unsubscribed" },
          ]}
        />
        <FilterDates label="Joined" from={filters.from} to={filters.to} />
      </AdminFilterBar>
      <p className="text-sm text-onwei-blue/70">
        {active ? `${total} match these filters` : `${total} in total`}
      </p>

      {entries.length === 0 ? (
        <p className="text-onwei-blue/70">
          {active
            ? "No Insider matches these filters."
            : "No Insiders yet. People show up here once they sign up."}
        </p>
      ) : (
        <>
          <AdminTable>
            <AdminTableHead>
              <AdminTableHeaderCell>No.</AdminTableHeaderCell>
              <AdminTableHeaderCell>Name</AdminTableHeaderCell>
              <AdminTableHeaderCell>Insider code</AdminTableHeaderCell>
              <AdminTableHeaderCell>Email</AdminTableHeaderCell>
              <AdminTableHeaderCell>Phone</AdminTableHeaderCell>
              <AdminTableHeaderCell>Fitness level</AdminTableHeaderCell>
              <AdminTableHeaderCell>Application</AdminTableHeaderCell>
              <AdminTableHeaderCell>Came from</AdminTableHeaderCell>
              <AdminTableHeaderCell>Location</AdminTableHeaderCell>
              <AdminTableHeaderCell>Address link</AdminTableHeaderCell>
              <AdminTableHeaderCell>Status</AdminTableHeaderCell>
              <AdminTableHeaderCell>Joined</AdminTableHeaderCell>
            </AdminTableHead>
            <tbody>
              {entries.map((entry, index) => (
                <AdminTableRow key={entry.id}>
                  <AdminTableCell>{firstSerial - index}</AdminTableCell>
                  <AdminTableCell>{entry.fullName}</AdminTableCell>
                  <AdminTableCell>
                    {entry.insiderCode ? (
                      <span className="font-mono font-semibold tracking-wider">
                        {entry.insiderCode}
                      </span>
                    ) : (
                      <span className="text-onwei-blue/50">Not yet</span>
                    )}
                    {entry.codeEmailedAt ? (
                      <span className="block text-xs text-onwei-blue/60">
                        Emailed
                      </span>
                    ) : null}
                  </AdminTableCell>
                  <AdminTableCell>{entry.email}</AdminTableCell>
                  <AdminTableCell>{entry.phone}</AdminTableCell>
                  <AdminTableCell>{entry.movementFlex ?? "-"}</AdminTableCell>
                  <AdminTableCell>
                    <MemberAnswers
                      name={entry.fullName}
                      answers={{
                        activity: entry.activity,
                        joinReasons: entry.joinReasons,
                        sessionPick: entry.sessionPick,
                        gearWish: entry.gearWish,
                        approvedOn: entry.reviewedAt
                          ? formatIstDate(entry.reviewedAt)
                          : null,
                      }}
                    />
                  </AdminTableCell>
                  <AdminTableCell>
                    {describeSource(entry)}
                    {entry.utmCampaign ? ` (${entry.utmCampaign})` : ""}
                    <span className="block text-xs text-onwei-blue/60">
                      {entry.source === "insiders_page"
                        ? "Signed up on the Insiders page"
                        : "Signed up on the waitlist page"}
                    </span>
                  </AdminTableCell>
                  <AdminTableCell>
                    {[entry.city, entry.country].filter(Boolean).join(", ") ||
                      "-"}
                  </AdminTableCell>
                  <AdminTableCell>
                    <AddressLinkCell
                      url={entry.insiderCode ? addressUrlFor(entry.id) : null}
                      insiderCode={entry.insiderCode}
                      firstName={firstNameOf(entry.fullName)}
                      hasCardAddress={entry.hasCardAddress}
                    />
                  </AdminTableCell>
                  <AdminTableCell>
                    <AdminBadge
                      tone={entry.unsubscribedAt ? "problem" : "success"}
                    >
                      {entry.unsubscribedAt ? "Unsubscribed" : "Member"}
                    </AdminBadge>
                  </AdminTableCell>
                  <AdminTableCell>
                    {formatIstDate(entry.submittedAt)}
                  </AdminTableCell>
                </AdminTableRow>
              ))}
            </tbody>
          </AdminTable>
        </>
      )}
      <AdminPager
        pathname="/insiders"
        page={page}
        hasNext={hasNext}
        params={{
          tab: "members",
          ...Object.fromEntries(new URLSearchParams(query)),
        }}
      />
    </div>
  );
}

function AddressLinkCell({
  url,
  insiderCode,
  firstName,
  hasCardAddress,
}: {
  url: string | null;
  insiderCode: string | null;
  firstName: string;
  hasCardAddress: boolean;
}) {
  if (!insiderCode) {
    return (
      <span className="text-sm text-onwei-blue/50">Give them a code first</span>
    );
  }
  if (!url) {
    return (
      <span className="text-sm text-onwei-blue/50">
        Link not set up yet. Ask your developer to add the Insider link secret.
      </span>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <CopyAddressLink
        url={url}
        message={insiderShareMessage({
          firstName,
          insiderCode,
          addressUrl: url,
        })}
      />
      <span className="text-xs text-onwei-blue/60">
        {hasCardAddress ? "Address shared" : "No address yet"}
      </span>
    </div>
  );
}
