import {
  getInsiderJoinMode,
  JOIN_REASONS,
  listApplications,
} from "@onwei/core";
import { pageWindow, trimPage } from "../_lib/pagination";
import {
  AdminButton,
  AdminCard,
  AdminFilterBar,
  AdminPager,
  EmptyState,
  FilterDates,
  FilterSearch,
  FilterSelect,
} from "../_components/ui";
import { applicationFiltersFrom } from "./_applicationFilters";
import { ApplicationsList, JoinModeSwitch } from "./_applicationsClient";

/**
 * Insiders > Applications (invite-only Insiders). People who applied wait
 * here; approving gives them a code and sends the welcome, rejecting keeps
 * the row so the same mobile can't apply again.
 */
export async function ApplicationsTab({
  canManage,
  page,
  params,
}: {
  canManage: boolean;
  page: number;
  params: Record<string, string | undefined>;
}) {
  const filters = applicationFiltersFrom(params);
  const [mode, { rows, total, waiting }] = await Promise.all([
    getInsiderJoinMode(),
    listApplications(filters, pageWindow(page)),
  ]);
  const { rows: shown, hasNext } = trimPage(rows);
  const active = Boolean(
    filters.status !== "APPLIED" ||
    filters.activity ||
    filters.reason ||
    filters.from ||
    filters.to ||
    filters.search,
  );
  const query = new URLSearchParams(
    Object.entries({
      status: filters.status === "APPLIED" ? undefined : filters.status,
      activity: filters.activity,
      reason: filters.reason,
      from: filters.from,
      to: filters.to,
      q: filters.search,
    }).filter((e): e is [string, string] => Boolean(e[1])),
  ).toString();

  return (
    <div className="flex flex-col gap-6">
      <AdminCard className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-onwei-blue">
          How people join
        </h2>
        <JoinModeSwitch mode={mode} canManage={canManage} />
      </AdminCard>

      <AdminFilterBar
        pathname="/insiders"
        keep={{ tab: "applications" }}
        active={active}
        actions={
          <a href={`/api/insiders/applications/export?${query}`}>
            <AdminButton type="button" variant="secondary">
              {active ? "Export these as CSV" : "Export as CSV"}
            </AdminButton>
          </a>
        }
      >
        <FilterSelect
          label="Show"
          name="status"
          allLabel={`Waiting (${waiting})`}
          defaultValue={filters.status === "APPLIED" ? "" : filters.status}
          options={[
            { value: "APPROVED", label: "Approved" },
            { value: "REJECTED", label: "Rejected" },
          ]}
        />
        <FilterSearch
          label="Fitness activity"
          name="activity"
          defaultValue={filters.activity}
          placeholder="e.g. pilates"
        />
        <FilterSelect
          label="Why they want to join"
          name="reason"
          allLabel="Any reason"
          defaultValue={filters.reason}
          options={JOIN_REASONS.map((r) => ({ value: r, label: r }))}
        />
        <FilterDates label="Applied" from={filters.from} to={filters.to} />
        <FilterSearch
          label="Name, email or phone"
          defaultValue={filters.search}
        />
      </AdminFilterBar>
      <p className="text-sm text-onwei-blue/70">
        Approved people also move to Members, where View answers shows what they
        told us.
      </p>

      <p className="text-sm text-onwei-blue/70">{total} matching</p>
      {shown.length === 0 ? (
        <EmptyState
          title={
            filters.status === "APPLIED"
              ? "No applications waiting"
              : "Nothing matches these filters"
          }
          description={
            mode === "OPEN"
              ? "Joining is open right now, so nobody needs to apply. Switch to invite or apply above when you're ready."
              : "New applications from the Insiders page show up here."
          }
        />
      ) : (
        <ApplicationsList
          canManage={canManage && filters.status === "APPLIED"}
          rows={shown.map((r) => ({
            ...r,
            submittedAt: r.submittedAt.toISOString(),
            reviewedAt: r.reviewedAt?.toISOString() ?? null,
          }))}
        />
      )}
      <AdminPager
        pathname="/insiders"
        page={page}
        hasNext={hasNext}
        params={{
          tab: "applications",
          ...Object.fromEntries(new URLSearchParams(query)),
        }}
      />
    </div>
  );
}
